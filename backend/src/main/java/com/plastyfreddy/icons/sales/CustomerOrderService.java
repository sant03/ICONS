package com.plastyfreddy.icons.sales;

import com.plastyfreddy.icons.audit.AuditService;
import com.plastyfreddy.icons.catalog.StockService;
import com.plastyfreddy.icons.catalog.domain.MovementType;
import com.plastyfreddy.icons.catalog.domain.Product;
import com.plastyfreddy.icons.catalog.domain.ProductPriceVariant;
import com.plastyfreddy.icons.catalog.domain.ProductPriceVariantRepository;
import com.plastyfreddy.icons.catalog.domain.ProductRepository;
import com.plastyfreddy.icons.dispatches.domain.DispatchRepository;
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
import java.util.Objects;

@Service
@RequiredArgsConstructor
@Slf4j
public class CustomerOrderService {

    private static final String MANAGER_ROLE = "gerencial";
    private static final String ADMIN_ROLE = "administrativo";

    private final CustomerOrderRepository orderRepository;
    private final SaleRepository saleRepository;
    private final ProductRepository productRepository;
    private final SequenceService sequenceService;
    private final DispatchRepository dispatchRepository;
    private final NotificationService notificationService;
    private final AuditService auditService;
    private final ProductPriceVariantRepository productPriceVariantRepository;
    private final StockService stockService;
    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public Page<CustomerOrderResponse> list(String search, String status,
                                              LocalDate from, LocalDate to, Pageable pageable) {
        Long tenantId = TenantContext.require();
        Long blId = BusinessLineContext.get();

        Page<CustomerOrder> page;
        if (from != null && to != null) {
            page = orderRepository.findByTenantIdAndBusinessLineAndDateBetween(tenantId, blId, from, to, pageable);
        } else if (search != null && !search.isBlank()) {
            page = orderRepository.searchByTenantIdAndBusinessLine(tenantId, blId, search.trim(), pageable);
        } else if (status != null) {
            page = orderRepository.findByTenantIdAndBusinessLineAndStatus(tenantId, blId, status, pageable);
        } else {
            page = orderRepository.findByTenantIdAndBusinessLine(tenantId, blId, pageable);
        }
        return page.map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public CustomerOrderResponse getById(Long id) {
        Long tenantId = TenantContext.require();
        CustomerOrder order = orderRepository.findByIdAndTenantId(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Pedido", id));
        return toResponse(order);
    }

    @Transactional
    public CustomerOrderResponse create(CreateOrderRequest request) {
        Long tenantId = TenantContext.require();
        if (request.date() != null && request.date().isAfter(LocalDate.now())) {
            throw new BusinessException("No es posible registrar pedidos con una fecha futura");
        }
        String code = sequenceService.nextCode("CUSTOMER_ORDER");

        String paymentStatus = (request.paymentStatus() != null && !request.paymentStatus().isBlank())
            ? request.paymentStatus().trim()
            : "Pagado";
        String status = "Pagado".equalsIgnoreCase(paymentStatus) ? "COMPLETED" : "PENDING";

        CustomerOrder order = CustomerOrder.builder()
            .code(code)
            .customerId(request.customerId())
            .customerName(request.customerName())
            .date(request.date())
            .status(status)
            .paymentStatus(paymentStatus)
            .comments(request.comments())
            .itemsSummary(request.itemsSummary())
            .businessLineId(request.businessLineId() != null ? request.businessLineId() : BusinessLineContext.get())
            .build();

        int totalUnits = 0;
        BigDecimal totalAmount = BigDecimal.ZERO;
        BigDecimal totalCost = BigDecimal.ZERO;

        if (request.items() != null && !request.items().isEmpty()) {
            StringBuilder summary = new StringBuilder();
            for (int i = 0; i < request.items().size(); i++) {
                var itemReq = request.items().get(i);
                Product product = productRepository
                    .findByIdAndTenantIdAndDeletedAtIsNull(itemReq.productId(), tenantId)
                    .orElseThrow(() -> BusinessException.notFound("Producto", itemReq.productId()));

                BigDecimal unitPrice = itemReq.unitPrice();
                String variantLabel = normalizeVariantLabel(itemReq.priceVariantLabel());
                if (variantLabel != null) {
                    ProductPriceVariant variant = resolveVariant(tenantId, product.getId(), variantLabel);
                    unitPrice = variant.getPrice();
                    variantLabel = variant.getLabel();
                }
                BigDecimal lineTotal = unitPrice.multiply(BigDecimal.valueOf(itemReq.quantity()));
                BigDecimal lineCost = (product.getPurchasePrice() != null ? product.getPurchasePrice() : BigDecimal.ZERO)
                    .multiply(BigDecimal.valueOf(itemReq.quantity()));

                CustomerOrderItem item = CustomerOrderItem.builder()
                    .productId(product.getId())
                    .productName(product.getReference())
                    .productCode(product.getCode())
                    .quantity(itemReq.quantity())
                    .unitPrice(unitPrice)
                    .total(lineTotal)
                    .priceVariantLabel(variantLabel)
                    .build();

                order.addItem(item);
                totalUnits += itemReq.quantity();
                totalAmount = totalAmount.add(lineTotal);
                totalCost = totalCost.add(lineCost);

                if (i > 0) summary.append(", ");
                summary.append(product.getReference()).append(" × ").append(itemReq.quantity());
            }

            if (request.itemsSummary() == null || request.itemsSummary().isBlank()) {
                String s = summary.toString();
                order.setItemsSummary(s.length() > 500 ? s.substring(0, 500) : s);
            }
        }

        order.setTotalUnits(totalUnits);
        order.setTotalAmount(totalAmount);
        order.setTotalCost(totalCost);
        BigDecimal profit = totalAmount.subtract(totalCost);
        order.setProfit(profit);
        order.setProfitMargin(totalAmount.compareTo(BigDecimal.ZERO) > 0
            ? profit.multiply(BigDecimal.valueOf(100)).divide(totalAmount, 2, java.math.RoundingMode.HALF_UP)
            : BigDecimal.ZERO);

        BigDecimal amountPaid = resolveAmountPaid(request.amountPaid(), paymentStatus, totalAmount);
        order.setAmountPaid(amountPaid);
        order.setAmountDue(totalAmount.subtract(amountPaid));

        order = orderRepository.save(order);

        // Deduct stock after save so movements reference the real order id.
        for (CustomerOrderItem item : order.getItems()) {
            stockService.adjustStock(item.getProductId(), MovementType.SALE_OUT,
                item.getQuantity(), "CUSTOMER_ORDER", order.getId(), "Pedido " + code);
        }

        notifyOrderCreated(tenantId, order);

        auditService.log("CREATE", "ORDERS", "CustomerOrder", order.getId(),
            "Pedido creado: " + order.getCode() + " - " + order.getCustomerName(), null);
        return toResponse(order);
    }

    @Transactional
    public CustomerOrderResponse linkSale(Long orderId, Long saleId) {
        Long tenantId = TenantContext.require();
        CustomerOrder order = orderRepository.findByIdAndTenantId(orderId, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Pedido", orderId));

        Sale sale = saleRepository.findByIdAndTenantIdWithItems(saleId, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Venta", saleId));

        if (order.getSales().stream().anyMatch(s -> Objects.equals(s.getId(), saleId))) {
            throw new BusinessException("La venta ya está vinculada a este pedido");
        }

        String orderCustomer = normalizeCustomer(order.getCustomerId(), order.getCustomerName());
        String saleCustomer = normalizeCustomer(sale.getCustomerId(), sale.getCustomerName());
        if (orderCustomer != null && saleCustomer != null && !orderCustomer.equals(saleCustomer)) {
            throw new BusinessException("Solo se pueden agrupar ventas del mismo cliente en un pedido");
        }

        boolean mixedExisting = order.getSales().stream()
            .map(s -> normalizeCustomer(s.getCustomerId(), s.getCustomerName()))
            .filter(Objects::nonNull)
            .anyMatch(c -> saleCustomer != null && !c.equals(saleCustomer));
        if (mixedExisting) {
            throw new BusinessException("Solo se pueden agrupar ventas del mismo cliente en un pedido");
        }

        if (order.getCustomerId() == null && sale.getCustomerId() != null) {
            order.setCustomerId(sale.getCustomerId());
        }
        if ((order.getCustomerName() == null || order.getCustomerName().isBlank()) && sale.getCustomerName() != null) {
            order.setCustomerName(sale.getCustomerName());
        }

        order.getSales().add(sale);
        recalculate(order);

        return toResponse(order);
    }

    @Transactional
    public CustomerOrderResponse updateStatus(Long id, String status) {
        Long tenantId = TenantContext.require();
        CustomerOrder order = orderRepository.findByIdAndTenantId(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Pedido", id));
        order.setStatus(status);
        if ("COMPLETED".equals(status) || "CANCELLED".equals(status)) {
            order.setAvailableForDispatch(false);
        }
        auditService.log("STATUS", "ORDERS", "CustomerOrder", order.getId(),
            "Pedido " + order.getCode() + ": estado " + status, null);
        return toResponse(order);
    }

    @Transactional
    public CustomerOrderResponse update(Long id, CreateOrderRequest request) {
        Long tenantId = TenantContext.require();
        CustomerOrder order = orderRepository.findByIdAndTenantId(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Pedido", id));

        if (dispatchRepository.existsByTenantIdAndOrderId(tenantId, id)) {
            throw new BusinessException("No se puede editar un pedido que ya tiene despacho asignado");
        }
        if (request.date() != null && request.date().isAfter(LocalDate.now())) {
            throw new BusinessException("No es posible registrar pedidos con una fecha futura");
        }

        order.setCustomerId(request.customerId());
        order.setCustomerName(request.customerName());
        order.setDate(request.date());
        if (request.paymentStatus() != null) order.setPaymentStatus(request.paymentStatus());
        order.setComments(request.comments());
        if (request.businessLineId() != null) order.setBusinessLineId(request.businessLineId());

        // Direct orders own their stock movements. Orders composed only of linked
        // sales have no own items and must not touch stock (the sales already did).
        boolean hasDirectItems = order.getItems() != null && !order.getItems().isEmpty();
        boolean isSalesAggregate = !hasDirectItems && order.getSales() != null && !order.getSales().isEmpty();
        // Backward compat: orders created before stock-deduction fix never deducted.
        boolean hadDeduction = hasDirectItems && stockService.hasMovements(
            tenantId, "CUSTOMER_ORDER", order.getId(), MovementType.SALE_OUT);
        if (hadDeduction) {
            for (CustomerOrderItem oldItem : new java.util.ArrayList<>(order.getItems())) {
                stockService.adjustStock(oldItem.getProductId(), MovementType.RETURN_IN,
                    oldItem.getQuantity(), "CUSTOMER_ORDER", order.getId(),
                    "Devolución por edición de pedido " + order.getCode());
            }
        }

        order.getItems().clear();
        int totalUnits = 0;
        BigDecimal totalAmount = BigDecimal.ZERO;
        BigDecimal totalCost = BigDecimal.ZERO;

        if (request.items() != null && !request.items().isEmpty()) {
            StringBuilder summary = new StringBuilder();
            for (int i = 0; i < request.items().size(); i++) {
                var itemReq = request.items().get(i);
                Product product = productRepository
                    .findByIdAndTenantIdAndDeletedAtIsNull(itemReq.productId(), tenantId)
                    .orElseThrow(() -> BusinessException.notFound("Producto", itemReq.productId()));

                BigDecimal unitPrice = itemReq.unitPrice();
                String variantLabel = normalizeVariantLabel(itemReq.priceVariantLabel());
                if (variantLabel != null) {
                    ProductPriceVariant variant = resolveVariant(tenantId, product.getId(), variantLabel);
                    unitPrice = variant.getPrice();
                    variantLabel = variant.getLabel();
                }
                BigDecimal lineTotal = unitPrice.multiply(BigDecimal.valueOf(itemReq.quantity()));
                BigDecimal lineCost = (product.getPurchasePrice() != null ? product.getPurchasePrice() : BigDecimal.ZERO)
                    .multiply(BigDecimal.valueOf(itemReq.quantity()));

                CustomerOrderItem item = CustomerOrderItem.builder()
                    .productId(product.getId())
                    .productName(product.getReference())
                    .productCode(product.getCode())
                    .quantity(itemReq.quantity())
                    .unitPrice(unitPrice)
                    .total(lineTotal)
                    .priceVariantLabel(variantLabel)
                    .build();

                order.addItem(item);
                totalUnits += itemReq.quantity();
                totalAmount = totalAmount.add(lineTotal);
                totalCost = totalCost.add(lineCost);

                // Deduct stock for direct orders only; sales-linked aggregates must
                // not touch stock because their linked sales already did.
                // Also deduct when an old pre-fix order is edited (no prior deduction).
                if (!isSalesAggregate) {
                    stockService.adjustStock(product.getId(), MovementType.SALE_OUT,
                        itemReq.quantity(), "CUSTOMER_ORDER", order.getId(),
                        "Pedido " + order.getCode() + " (edición)");
                }

                if (i > 0) summary.append(", ");
                summary.append(product.getReference()).append(" × ").append(itemReq.quantity());
            }
            String s = summary.toString();
            order.setItemsSummary(s.length() > 500 ? s.substring(0, 500) : s);
        }

        order.setTotalUnits(totalUnits);
        order.setTotalAmount(totalAmount);
        order.setTotalCost(totalCost);
        BigDecimal profit = totalAmount.subtract(totalCost);
        order.setProfit(profit);
        order.setProfitMargin(totalAmount.compareTo(BigDecimal.ZERO) > 0
            ? profit.multiply(BigDecimal.valueOf(100)).divide(totalAmount, 2, java.math.RoundingMode.HALF_UP)
            : BigDecimal.ZERO);

        String paymentStatus = (request.paymentStatus() != null && !request.paymentStatus().isBlank())
            ? request.paymentStatus().trim() : order.getPaymentStatus();
        order.setPaymentStatus(paymentStatus);
        order.setStatus("Pagado".equalsIgnoreCase(paymentStatus) ? "COMPLETED" : "PENDING");

        BigDecimal amountPaid = resolveAmountPaid(request.amountPaid(), paymentStatus, totalAmount);
        order.setAmountPaid(amountPaid);
        order.setAmountDue(totalAmount.subtract(amountPaid));

        auditService.log("UPDATE", "ORDERS", "CustomerOrder", order.getId(),
            "Pedido actualizado: " + order.getCode(), null);
        return toResponse(order);
    }

    @Transactional
    public void delete(Long id) {
        Long tenantId = TenantContext.require();
        CustomerOrder order = orderRepository.findByIdAndTenantId(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Pedido", id));

        if (dispatchRepository.existsByTenantIdAndOrderId(tenantId, id)) {
            throw new BusinessException("No se puede eliminar un pedido que ya tiene despacho asignado");
        }

        // Only direct orders own stock; sales-linked aggregates do not.
        // Backward compat: pre-fix orders never deducted stock, so don't return it.
        boolean hasDirectItems = order.getItems() != null && !order.getItems().isEmpty();
        boolean hadDeduction = hasDirectItems && stockService.hasMovements(
            tenantId, "CUSTOMER_ORDER", order.getId(), MovementType.SALE_OUT);
        if (hadDeduction) {
            for (CustomerOrderItem item : order.getItems()) {
                stockService.adjustStock(item.getProductId(), MovementType.RETURN_IN,
                    item.getQuantity(), "CUSTOMER_ORDER", order.getId(),
                    "Devolución por eliminación de pedido " + order.getCode());
            }
        }

        orderRepository.delete(order);
        auditService.log("DELETE", "ORDERS", "CustomerOrder", order.getId(),
            "Pedido eliminado: " + order.getCode(), null);
    }

    @Transactional
    public CustomerOrderResponse toggleAvailableForDispatch(Long id) {
        Long tenantId = TenantContext.require();
        CustomerOrder order = orderRepository.findByIdAndTenantId(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Pedido", id));
        order.setAvailableForDispatch(!order.isAvailableForDispatch());
        return toResponse(order);
    }

    @Transactional
    public int bulkSendPendingToDispatch() {
        Long tenantId = TenantContext.require();
        return orderRepository.bulkSetAvailableForDispatch(tenantId, "PENDING");
    }

    private void recalculate(CustomerOrder order) {
        int totalUnits = 0;
        BigDecimal totalAmount = BigDecimal.ZERO;
        BigDecimal totalCost = BigDecimal.ZERO;

        if (order.getItems() != null && !order.getItems().isEmpty()) {
            for (CustomerOrderItem item : order.getItems()) {
                totalUnits += item.getQuantity();
                totalAmount = totalAmount.add(item.getTotal());
                Product product = productRepository.findById(item.getProductId()).orElse(null);
                if (product != null && product.getPurchasePrice() != null) {
                    totalCost = totalCost.add(product.getPurchasePrice().multiply(BigDecimal.valueOf(item.getQuantity())));
                }
            }
        } else {
            for (Sale sale : order.getSales()) {
                if (!sale.isCancelled()) {
                    for (SaleItem item : sale.getItems()) {
                        totalUnits += item.getQuantity();
                    }
                    totalAmount = totalAmount.add(sale.getTotal());
                    totalCost = totalCost.add(sale.getTotalCost() != null ? sale.getTotalCost() : BigDecimal.ZERO);
                }
            }
        }

        order.setTotalUnits(totalUnits);
        order.setTotalAmount(totalAmount);
        order.setTotalCost(totalCost);
        BigDecimal profit = totalAmount.subtract(totalCost);
        order.setProfit(profit);
        order.setProfitMargin(totalAmount.compareTo(BigDecimal.ZERO) > 0
            ? profit.multiply(BigDecimal.valueOf(100)).divide(totalAmount, 2, java.math.RoundingMode.HALF_UP)
            : BigDecimal.ZERO);
    }

    private BigDecimal resolveAmountPaid(BigDecimal requested, String paymentStatus, BigDecimal total) {
        if ("Pagado".equalsIgnoreCase(paymentStatus)) return total;
        if ("Pendiente".equalsIgnoreCase(paymentStatus)) return BigDecimal.ZERO;
        if (requested != null) return requested;
        return BigDecimal.ZERO;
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

    private String normalizeCustomer(Long customerId, String customerName) {
        if (customerId != null) return "ID:" + customerId;
        if (customerName == null) return null;
        String name = customerName.trim();
        if (name.isBlank()) return null;
        if ("cliente varios".equalsIgnoreCase(name)) return null;
        return "NAME:" + name.toLowerCase();
    }

    private void notifyOrderCreated(Long tenantId, CustomerOrder order) {
        List<User> recipients = userRepository.findByTenantIdAndRoleNameIn(
            tenantId, List.of(MANAGER_ROLE, ADMIN_ROLE));
        if (recipients.isEmpty()) {
            log.warn("No hay usuarios Administrativo/Gerencial para notificar el pedido {} (tenant {}).",
                order.getCode(), tenantId);
            return;
        }
        String title = "Nuevo pedido " + order.getCode();
        String description = "Pedido por $"
            + order.getTotalAmount().setScale(0, java.math.RoundingMode.HALF_UP).toPlainString()
            + " de " + order.getCustomerName();
        String link = "/orders";
        for (User recipient : recipients) {
            notificationService.send(tenantId, recipient.getId(), NotificationType.ORDER,
                title, description, link);
        }
    }

    private CustomerOrderResponse toResponse(CustomerOrder o) {
        var saleIds = o.getSales().stream().map(Sale::getId).toList();
        List<CustomerOrderItemResponse> items;
        if (o.getItems() != null && !o.getItems().isEmpty()) {
            items = o.getItems().stream()
                .map(i -> new CustomerOrderItemResponse(
                    i.getId(), i.getProductId(), i.getProductName(), i.getProductCode(),
                    i.getQuantity(), i.getUnitPrice(), i.getTotal(),
                    i.getPriceVariantLabel()))
                .toList();
        } else {
            items = o.getSales().stream()
                .filter(s -> !s.isCancelled())
                .flatMap(s -> s.getItems().stream())
                .map(si -> new CustomerOrderItemResponse(
                    si.getId(), si.getProductId(), si.getProductName(), null,
                    si.getQuantity(), si.getUnitPrice(), si.getTotal(),
                    si.getPriceVariantLabel()))
                .toList();
        }
        return new CustomerOrderResponse(
            o.getId(), o.getCode(), o.getCustomerId(), o.getCustomerName(),
            o.getDate(), o.getStatus(), o.getPaymentStatus(),
            o.getTotalUnits(), o.getTotalAmount(),
            o.getTotalCost(), o.getProfit(), o.getProfitMargin(),
            o.getAmountPaid(), o.getAmountDue(),
            o.getItemsSummary(), o.getComments(),
            o.isAvailableForDispatch(),
            items, saleIds, o.getCreatedAt(),
            o.getBusinessLineId()
        );
    }
}
