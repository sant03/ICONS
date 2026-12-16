package com.plastyfreddy.icons.sales;

import com.plastyfreddy.icons.audit.AuditService;
import com.plastyfreddy.icons.catalog.StockService;
import com.plastyfreddy.icons.catalog.domain.MovementType;
import com.plastyfreddy.icons.catalog.domain.Product;
import com.plastyfreddy.icons.catalog.domain.ProductPriceVariant;
import com.plastyfreddy.icons.catalog.domain.ProductPriceVariantRepository;
import com.plastyfreddy.icons.catalog.domain.ProductRepository;
import com.plastyfreddy.icons.notifications.NotificationService;
import com.plastyfreddy.icons.notifications.domain.NotificationType;
import com.plastyfreddy.icons.sales.domain.*;
import com.plastyfreddy.icons.sales.dto.*;
import com.plastyfreddy.icons.sequence.SequenceService;
import com.plastyfreddy.icons.shared.businessline.BusinessLineContext;
import com.plastyfreddy.icons.shared.exception.BusinessException;
import com.plastyfreddy.icons.shared.security.CurrentUser;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import com.plastyfreddy.icons.auth.domain.User;
import com.plastyfreddy.icons.auth.domain.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class SaleService {

    private static final String MANAGER_ROLE = "gerencial";
    private static final String ADMIN_ROLE = "administrativo";

    private final SaleRepository saleRepository;
    private final ProductRepository productRepository;
    private final StockService stockService;
    private final SequenceService sequenceService;
    private final NotificationService notificationService;
    private final AuditService auditService;
    private final ProductPriceVariantRepository productPriceVariantRepository;
    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public Page<SaleResponse> list(String search, Long customerId, String paymentStatus,
                                   LocalDate from, LocalDate to, Pageable pageable) {
        Long tenantId = TenantContext.require();
        Long blId = BusinessLineContext.get();

        Page<Sale> page;
        if (from != null && to != null) {
            page = saleRepository.findByTenantIdAndBusinessLineAndDateBetween(tenantId, blId, from, to, pageable);
        } else if (search != null && !search.isBlank()) {
            page = saleRepository.searchByTenantIdAndBusinessLine(tenantId, blId, search.trim(), pageable);
        } else if (customerId != null) {
            page = saleRepository.findByTenantIdAndBusinessLineAndCustomerId(tenantId, blId, customerId, pageable);
        } else if (paymentStatus != null) {
            page = saleRepository.findByTenantIdAndBusinessLineAndPaymentStatus(
                tenantId, blId, PaymentStatus.valueOf(paymentStatus), pageable);
        } else {
            page = saleRepository.findByTenantIdAndBusinessLine(tenantId, blId, pageable);
        }
        return page.map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public SaleResponse getById(Long id) {
        Long tenantId = TenantContext.require();
        Sale sale = saleRepository.findByIdAndTenantIdWithItems(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Venta", id));
        return toResponse(sale);
    }

    @Transactional
    public SaleResponse create(CreateSaleRequest request) {
        Long tenantId = TenantContext.require();
        if (request.date() != null && request.date().isAfter(LocalDate.now())) {
            throw new BusinessException("No es posible registrar ventas con una fecha futura");
        }
        String code = sequenceService.nextCode("SALE");

        Sale sale = Sale.builder()
            .code(code)
            .customerId(request.customerId())
            .customerName(request.customerName())
            .date(request.date())
            .notes(request.notes())
            .businessLineId(request.businessLineId() != null ? request.businessLineId() : BusinessLineContext.get())
            .build();

        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal totalCost = BigDecimal.ZERO;

        for (var itemReq : request.items()) {
            Product product = productRepository
                .findByIdAndTenantIdAndDeletedAtIsNull(itemReq.productId(), tenantId)
                .orElseThrow(() -> BusinessException.notFound("Producto", itemReq.productId()));

            if (product.isBlocked()) {
                throw new BusinessException("El producto '%s' está bloqueado".formatted(product.getReference()));
            }

            BigDecimal unitPrice = product.getSalePrice();
            String variantLabel = normalizeVariantLabel(itemReq.priceVariantLabel());
            if (variantLabel != null) {
                ProductPriceVariant variant = resolveVariant(tenantId, product.getId(), variantLabel);
                unitPrice = variant.getPrice();
                variantLabel = variant.getLabel();
            }

            BigDecimal lineTotal = unitPrice.multiply(BigDecimal.valueOf(itemReq.quantity()));
            BigDecimal lineCost = (product.getPurchasePrice() != null ? product.getPurchasePrice() : BigDecimal.ZERO)
                .multiply(BigDecimal.valueOf(itemReq.quantity()));

            SaleItem item = SaleItem.builder()
                .productId(product.getId())
                .productName(product.getReference())
                .quantity(itemReq.quantity())
                .unitPrice(unitPrice)
                .total(lineTotal)
                .priceVariantLabel(variantLabel)
                .build();
            sale.addItem(item);

            subtotal = subtotal.add(lineTotal);
            totalCost = totalCost.add(lineCost);

            stockService.adjustStock(product.getId(), MovementType.SALE_OUT,
                itemReq.quantity(), "SALE", null, "Venta " + code);
        }

        sale.setSubtotal(subtotal);
        sale.setTotal(subtotal);
        sale.setTotalCost(totalCost);
        BigDecimal profit = subtotal.subtract(totalCost);
        sale.setProfit(profit);
        sale.setProfitMargin(subtotal.compareTo(BigDecimal.ZERO) > 0
            ? profit.multiply(BigDecimal.valueOf(100)).divide(subtotal, 2, java.math.RoundingMode.HALF_UP)
            : BigDecimal.ZERO);

        BigDecimal amountPaid = request.amountPaid() != null ? request.amountPaid() : BigDecimal.ZERO;
        sale.setAmountPaid(amountPaid);
        sale.setAmountDue(subtotal.subtract(amountPaid));
        sale.setPaymentStatus(resolvePaymentStatus(amountPaid, subtotal));

        sale = saleRepository.save(sale);

        notifySaleCreated(tenantId, sale);

        auditService.log("CREATE", "SALES", "Sale", sale.getId(),
            "Venta registrada: " + sale.getCode() + " - " + sale.getCustomerName(), null);
        return toResponse(sale);
    }

    @Transactional
    public SaleResponse addPayment(Long id, PaymentRequest request) {
        Long tenantId = TenantContext.require();
        Sale sale = saleRepository.findByIdAndTenantIdWithItems(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Venta", id));

        if (sale.isCancelled()) {
            throw new BusinessException("No se puede abonar a una venta cancelada");
        }
        if (sale.getPaymentStatus() == PaymentStatus.PAGADO) {
            throw new BusinessException("La venta ya está pagada");
        }

        BigDecimal newPaid = sale.getAmountPaid().add(request.amount());
        if (newPaid.compareTo(sale.getTotal()) > 0) {
            throw new BusinessException("El monto excede el total de la venta");
        }

        sale.setAmountPaid(newPaid);
        sale.setAmountDue(sale.getTotal().subtract(newPaid));
        sale.setPaymentStatus(resolvePaymentStatus(newPaid, sale.getTotal()));

        return toResponse(sale);
    }

    @Transactional
    public SaleResponse update(Long id, UpdateSaleRequest request) {
        Long tenantId = TenantContext.require();
        Sale sale = saleRepository.findByIdAndTenantIdWithItems(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Venta", id));

        if (sale.isCancelled()) {
            throw new BusinessException("No se puede editar una venta cancelada");
        }

        if (request.customerName() != null) {
            sale.setCustomerName(request.customerName().trim());
        }
        if (request.customerId() != null) {
            sale.setCustomerId(request.customerId());
        }
        if (request.date() != null) {
            if (request.date().isAfter(LocalDate.now())) {
                throw new BusinessException("No es posible registrar ventas con una fecha futura");
            }
            sale.setDate(request.date());
        }
        if (request.notes() != null) {
            sale.setNotes(request.notes());
        }
        if (request.businessLineId() != null) {
            sale.setBusinessLineId(request.businessLineId());
        }

        if (request.items() != null && !request.items().isEmpty()) {
            for (SaleItem oldItem : new java.util.ArrayList<>(sale.getItems())) {
                stockService.adjustStock(oldItem.getProductId(), MovementType.RETURN_IN,
                    oldItem.getQuantity(), "SALE", sale.getId(),
                    "Devolución por edición de venta " + sale.getCode());
            }
            sale.getItems().clear();

            BigDecimal subtotal = BigDecimal.ZERO;
            BigDecimal totalCost = BigDecimal.ZERO;
            for (var itemReq : request.items()) {
                Product product = productRepository
                    .findByIdAndTenantIdAndDeletedAtIsNull(itemReq.productId(), tenantId)
                    .orElseThrow(() -> BusinessException.notFound("Producto", itemReq.productId()));
                if (product.isBlocked()) {
                    throw new BusinessException("El producto '%s' está bloqueado".formatted(product.getReference()));
                }

                BigDecimal unitPrice = product.getSalePrice();
                String variantLabel = normalizeVariantLabel(itemReq.priceVariantLabel());
                if (variantLabel != null) {
                    ProductPriceVariant variant = resolveVariant(tenantId, product.getId(), variantLabel);
                    unitPrice = variant.getPrice();
                    variantLabel = variant.getLabel();
                }

                BigDecimal lineTotal = unitPrice.multiply(BigDecimal.valueOf(itemReq.quantity()));
                BigDecimal lineCost = (product.getPurchasePrice() != null ? product.getPurchasePrice() : BigDecimal.ZERO)
                    .multiply(BigDecimal.valueOf(itemReq.quantity()));

                SaleItem item = SaleItem.builder()
                    .productId(product.getId())
                    .productName(product.getReference())
                    .quantity(itemReq.quantity())
                    .unitPrice(unitPrice)
                    .total(lineTotal)
                    .priceVariantLabel(variantLabel)
                    .build();
                sale.addItem(item);
                subtotal = subtotal.add(lineTotal);
                totalCost = totalCost.add(lineCost);

                stockService.adjustStock(product.getId(), MovementType.SALE_OUT,
                    itemReq.quantity(), "SALE", sale.getId(), "Venta " + sale.getCode() + " (edición)");
            }

            sale.setSubtotal(subtotal);
            sale.setTotal(subtotal);
            sale.setTotalCost(totalCost);
            BigDecimal profit = subtotal.subtract(totalCost);
            sale.setProfit(profit);
            sale.setProfitMargin(subtotal.compareTo(BigDecimal.ZERO) > 0
                ? profit.multiply(BigDecimal.valueOf(100)).divide(subtotal, 2, java.math.RoundingMode.HALF_UP)
                : BigDecimal.ZERO);
        }

        BigDecimal paid = request.amountPaid() != null ? request.amountPaid() : sale.getAmountPaid();
        if (paid.compareTo(sale.getTotal()) > 0) {
            paid = sale.getTotal();
        }
        sale.setAmountPaid(paid);
        sale.setAmountDue(sale.getTotal().subtract(paid));
        sale.setPaymentStatus(resolvePaymentStatus(paid, sale.getTotal()));

        auditService.log("UPDATE", "SALES", "Sale", sale.getId(),
            "Venta actualizada: " + sale.getCode(), null);
        return toResponse(sale);
    }

    @Transactional
    public void cancel(Long id) {
        Long tenantId = TenantContext.require();
        Sale sale = saleRepository.findByIdAndTenantIdWithItems(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Venta", id));

        if (sale.isCancelled()) {
            throw new BusinessException("La venta ya está cancelada");
        }

        for (SaleItem item : sale.getItems()) {
            stockService.adjustStock(item.getProductId(), MovementType.RETURN_IN,
                item.getQuantity(), "SALE", sale.getId(),
                "Devolución por cancelación de venta " + sale.getCode());
        }

        sale.cancel();
        auditService.log("CANCEL", "SALES", "Sale", sale.getId(),
            "Venta cancelada: " + sale.getCode(), null);
    }

    @Transactional
    public void delete(Long id) {
        Long tenantId = TenantContext.require();
        Sale sale = saleRepository.findByIdAndTenantIdWithItems(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Venta", id));

        if (!sale.isCancelled()) {
            for (SaleItem item : sale.getItems()) {
                stockService.adjustStock(item.getProductId(), MovementType.RETURN_IN,
                    item.getQuantity(), "SALE", sale.getId(),
                    "Devolución por eliminación de venta " + sale.getCode());
            }
        }

        String code = sale.getCode();
        saleRepository.delete(sale);
        auditService.log("DELETE", "SALES", "Sale", id,
            "Venta eliminada: " + code, null);
    }

    private PaymentStatus resolvePaymentStatus(BigDecimal paid, BigDecimal total) {
        if (paid.compareTo(total) >= 0) return PaymentStatus.PAGADO;
        if (paid.compareTo(BigDecimal.ZERO) > 0) return PaymentStatus.PARCIAL;
        return PaymentStatus.NO_PAGADO;
    }

    private String normalizeVariantLabel(String label) {
        if (label == null) return null;
        String trimmed = label.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private ProductPriceVariant resolveVariant(Long tenantId, Long productId, String label) {
        return productPriceVariantRepository.findByTenantIdAndProductIdOrderByIdAsc(tenantId, productId).stream()
            .filter(v -> v.getLabel() != null && v.getLabel().equalsIgnoreCase(label))
            .findFirst()
            .orElseThrow(() -> new BusinessException("La variante de precio '" + label + "' no existe para el producto seleccionado"));
    }

    private void notifySaleCreated(Long tenantId, Sale sale) {
        List<User> recipients = userRepository.findByTenantIdAndRoleNameIn(
            tenantId, List.of(MANAGER_ROLE, ADMIN_ROLE));
        if (recipients.isEmpty()) {
            log.warn("No hay usuarios Administrativo/Gerencial para notificar la venta {} (tenant {}).",
                sale.getCode(), tenantId);
            return;
        }
        String title = "Nueva venta " + sale.getCode();
        String description = "Venta por $"
            + sale.getTotal().setScale(0, java.math.RoundingMode.HALF_UP).toPlainString()
            + " a " + sale.getCustomerName();
        String link = "/sales";
        for (User recipient : recipients) {
            notificationService.send(tenantId, recipient.getId(), NotificationType.ORDER,
                title, description, link);
        }
    }

    private SaleResponse toResponse(Sale s) {
        var items = s.getItems().stream()
            .map(i -> new SaleItemResponse(
                i.getId(), i.getProductId(), i.getProductName(),
                i.getQuantity(), i.getUnitPrice(), i.getTotal(),
                i.getPriceVariantLabel()))
            .toList();
        return new SaleResponse(
            s.getId(), s.getCode(), s.getCustomerId(), s.getCustomerName(),
            s.getDate(), s.getSubtotal(), s.getTotal(),
            s.getTotalCost(), s.getProfit(), s.getProfitMargin(),
            s.getAmountPaid(), s.getAmountDue(),
            s.getPaymentStatus().name(), s.getStatus(), s.getNotes(),
            items, s.getCreatedAt(), s.getCreatedBy(),
            s.getBusinessLineId()
        );
    }
}
