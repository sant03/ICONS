package com.plastyfreddy.icons.purchases;

import com.plastyfreddy.icons.audit.AuditService;
import com.plastyfreddy.icons.auth.domain.User;
import com.plastyfreddy.icons.auth.domain.UserRepository;
import com.plastyfreddy.icons.catalog.StockService;
import com.plastyfreddy.icons.catalog.domain.MovementType;
import com.plastyfreddy.icons.catalog.domain.Product;
import com.plastyfreddy.icons.catalog.domain.ProductRepository;
import com.plastyfreddy.icons.notifications.NotificationService;
import com.plastyfreddy.icons.notifications.domain.NotificationType;
import com.plastyfreddy.icons.purchases.domain.*;
import com.plastyfreddy.icons.purchases.dto.*;
import com.plastyfreddy.icons.sequence.SequenceService;
import com.plastyfreddy.icons.shared.businessline.BusinessLineContext;
import com.plastyfreddy.icons.shared.exception.BusinessException;
import com.plastyfreddy.icons.shared.security.CurrentUser;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class PurchaseOrderService {

    private static final String MANAGER_ROLE = "gerencial";
    private static final String ADMIN_ROLE = "administrativo";

    private final PurchaseOrderRepository orderRepository;
    private final ProductRepository productRepository;
    private final SequenceService sequenceService;
    private final ScheduledOrderRuleRepository ruleRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final StockService stockService;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public Page<PurchaseOrderResponse> list(String search, String status, Pageable pageable) {
        Long tenantId = TenantContext.require();
        Long blId = BusinessLineContext.get();

        Page<PurchaseOrder> page;
        if (search != null && !search.isBlank()) {
            page = orderRepository.searchByTenantId(tenantId, search.trim(), pageable);
        } else if (status != null) {
            page = orderRepository.findByTenantIdAndStatus(
                tenantId, PurchaseOrderStatus.valueOf(status), pageable);
        } else {
            page = orderRepository.findByTenantIdAndBusinessLine(tenantId, blId, pageable);
        }
        return page.map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public PurchaseOrderResponse getById(Long id) {
        Long tenantId = TenantContext.require();
        PurchaseOrder order = orderRepository.findByIdAndTenantIdWithItems(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Orden de compra", id));
        return toResponse(order);
    }

    @Transactional
    public PurchaseOrderResponse create(CreatePurchaseOrderRequest request) {
        Long tenantId = TenantContext.require();
        String code = sequenceService.nextCode("PURCHASE_ORDER");

        PurchaseOrder order = PurchaseOrder.builder()
            .code(code)
            .supplierId(request.supplierId())
            .supplierName(request.supplierName())
            .supplierAddress(request.supplierAddress())
            .supplierPhone(request.supplierPhone())
            .supplierEmail(request.supplierEmail())
            .date(request.date())
            .madeOn(request.madeOn())
            .receptionDate(request.receptionDate())
            .madeBy(request.madeBy())
            .userUsername(CurrentUser.getUsername())
            .area(request.area())
            .paymentMethod(request.paymentMethod())
            .approvedBy(request.approvedBy())
            .scheduledDate(request.scheduledDate())
            .businessLineId(request.businessLineId() != null ? request.businessLineId() : BusinessLineContext.get())
            .build();

        BigDecimal total = BigDecimal.ZERO;
        int totalProducts = 0;

        for (var itemReq : request.items()) {
            Product product = productRepository
                .findByIdAndTenantIdAndDeletedAtIsNull(itemReq.productId(), tenantId)
                .orElseThrow(() -> BusinessException.notFound("Producto", itemReq.productId()));

            BigDecimal lineTotal = itemReq.unitPrice().multiply(BigDecimal.valueOf(itemReq.quantity()));

            PurchaseOrderItem item = PurchaseOrderItem.builder()
                .productId(product.getId())
                .productName(product.getReference())
                .quantity(itemReq.quantity())
                .unitPrice(itemReq.unitPrice())
                .total(lineTotal)
                .build();
            order.addItem(item);

            total = total.add(lineTotal);
            totalProducts += itemReq.quantity();
        }

        order.setTotal(total);
        order.setTotalProducts(totalProducts);

        order = orderRepository.save(order);
        notifyOrderCreated(tenantId, order);
        auditService.log("CREATE", "PURCHASE_ORDERS", "PurchaseOrder", order.getId(),
            "Orden de compra creada: " + order.getCode(), null);
        return toResponse(order);
    }

    @Transactional
    public PurchaseOrderResponse update(Long id, CreatePurchaseOrderRequest request) {
        Long tenantId = TenantContext.require();
        PurchaseOrder order = orderRepository.findByIdAndTenantIdWithItems(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Orden de compra", id));

        if (order.getStatus() != PurchaseOrderStatus.PENDIENTE
                && order.getStatus() != PurchaseOrderStatus.DISPONIBLE) {
            throw new BusinessException(
                "Solo se pueden editar órdenes en estado Pendiente o Disponible");
        }

        order.setSupplierId(request.supplierId());
        order.setSupplierName(request.supplierName());
        order.setSupplierAddress(request.supplierAddress());
        order.setSupplierPhone(request.supplierPhone());
        order.setSupplierEmail(request.supplierEmail());
        order.setDate(request.date());
        order.setMadeOn(request.madeOn());
        order.setReceptionDate(request.receptionDate());
        order.setMadeBy(request.madeBy());
        order.setArea(request.area());
        order.setPaymentMethod(request.paymentMethod());
        if (request.businessLineId() != null) order.setBusinessLineId(request.businessLineId());

        order.getItems().clear();

        BigDecimal total = BigDecimal.ZERO;
        int totalProducts = 0;
        for (var itemReq : request.items()) {
            Product product = productRepository
                .findByIdAndTenantIdAndDeletedAtIsNull(itemReq.productId(), tenantId)
                .orElseThrow(() -> BusinessException.notFound("Producto", itemReq.productId()));

            BigDecimal lineTotal = itemReq.unitPrice().multiply(BigDecimal.valueOf(itemReq.quantity()));

            PurchaseOrderItem item = PurchaseOrderItem.builder()
                .productId(product.getId())
                .productName(product.getReference())
                .quantity(itemReq.quantity())
                .unitPrice(itemReq.unitPrice())
                .total(lineTotal)
                .build();
            order.addItem(item);

            total = total.add(lineTotal);
            totalProducts += itemReq.quantity();
        }

        order.setTotal(total);
        order.setTotalProducts(totalProducts);

        return toResponse(order);
    }

    @Transactional
    public PurchaseOrderResponse updateStatus(Long id, String status) {
        Long tenantId = TenantContext.require();
        PurchaseOrder order = orderRepository.findByIdAndTenantIdWithItems(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Orden de compra", id));

        PurchaseOrderStatus newStatus = PurchaseOrderStatus.valueOf(status);
        PurchaseOrderStatus previousStatus = order.getStatus();
        order.setStatus(newStatus);

        // Aprobar una orden pendiente notifica a Administrativo y Gerencial.
        if (previousStatus == PurchaseOrderStatus.PENDIENTE
                && newStatus == PurchaseOrderStatus.DISPONIBLE) {
            order.setApprovedBy(CurrentUser.getUsername());
            notifyApproved(tenantId, order);
        }

        auditService.log("STATUS", "PURCHASE_ORDERS", "PurchaseOrder", order.getId(),
            "Orden de compra " + order.getCode() + ": estado " + newStatus.name(), null);
        return toResponse(order);
    }

    @Transactional
    public PurchaseOrderResponse restock(Long id, RestockPurchaseOrderRequest request) {
        Long tenantId = TenantContext.require();
        PurchaseOrder order = orderRepository.findByIdAndTenantIdWithItems(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Orden de compra", id));

        if (order.getStatus() != PurchaseOrderStatus.DISPONIBLE) {
            throw new BusinessException(
                "Solo se pueden reabastecer órdenes en estado Disponible");
        }

        var orderProductIds = order.getItems().stream()
            .map(PurchaseOrderItem::getProductId)
            .collect(Collectors.toSet());

        String notes = request.notes() != null && !request.notes().isBlank()
            ? request.notes().trim()
            : "Reabastecimiento desde orden " + order.getCode();

        var processed = new java.util.HashSet<Long>();
        var items = request.items() != null ? request.items() : java.util.List.<RestockPurchaseOrderRequest.RestockItemRequest>of();
        for (RestockPurchaseOrderRequest.RestockItemRequest item : items) {
            if (item == null || item.productId() == null) continue;
            if (!item.included() || item.receivedQty() <= 0) continue;
            if (!orderProductIds.contains(item.productId())) continue;
            if (!processed.add(item.productId())) continue;

            stockService.adjustStock(
                item.productId(),
                MovementType.PURCHASE_IN,
                item.receivedQty(),
                "PURCHASE_ORDER",
                order.getId(),
                notes
            );
        }

        order.setStatus(PurchaseOrderStatus.USADA);
        notifyRestock(tenantId, order);
        auditService.log("RESTOCK", "PURCHASE_ORDERS", "PurchaseOrder", order.getId(),
            "Orden de compra repuesta al stock: " + order.getCode(), null);
        return toResponse(order);
    }

    @Transactional
    public void delete(Long id) {
        Long tenantId = TenantContext.require();
        PurchaseOrder order = orderRepository.findByIdAndTenantIdWithItems(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Orden de compra", id));

        List<ScheduledOrderRule> activeRules = ruleRepository
            .findByTenantIdAndTemplateOrderId(tenantId, id)
            .stream()
            .filter(ScheduledOrderRule::isActive)
            .toList();

        if (!activeRules.isEmpty()) {
            String names = activeRules.stream()
                .map(ScheduledOrderRule::getName)
                .collect(Collectors.joining(", "));
            throw BusinessException.conflict(
                "No se puede eliminar la orden: es la plantilla de la programación activa '"
                    + names + "'. Pausa la programación o cambia su plantilla desde el panel "
                    + "'Programar Orden Automática' antes de eliminarla.");
        }

        auditService.log("DELETE", "PURCHASE_ORDERS", "PurchaseOrder", order.getId(),
            "Orden de compra eliminada: " + order.getCode(), null);
        orderRepository.delete(order);
    }

    private void notifyOrderCreated(Long tenantId, PurchaseOrder order) {
        List<User> recipients = userRepository.findByTenantIdAndRoleNameIn(
            tenantId, List.of(MANAGER_ROLE, ADMIN_ROLE));
        if (recipients.isEmpty()) {
            log.warn("No hay usuarios Administrativo/Gerencial para notificar la orden {} (tenant {}).",
                order.getCode(), tenantId);
            return;
        }
        String supplier = order.getSupplierName() != null && !order.getSupplierName().isBlank()
            ? order.getSupplierName() : "proveedor sin definir";
        String title = "Nueva orden de compra " + order.getCode();
        String description = "Orden por $"
            + order.getTotal().setScale(0, java.math.RoundingMode.HALF_UP).toPlainString()
            + " para " + supplier + ".";
        String link = "/purchase-order-detail/" + order.getId();
        for (User recipient : recipients) {
            notificationService.send(tenantId, recipient.getId(), NotificationType.ORDER,
                title, description, link);
        }
    }

    private void notifyRestock(Long tenantId, PurchaseOrder order) {
        List<User> recipients = userRepository.findByTenantIdAndRoleNameIn(
            tenantId, List.of(MANAGER_ROLE, ADMIN_ROLE));
        if (recipients.isEmpty()) return;
        String title = "Productos reabastecidos";
        String description = "Se reabastecieron los productos de la orden " + order.getCode() + ".";
        String link = "/purchase-order-detail/" + order.getId();
        for (User recipient : recipients) {
            notificationService.send(tenantId, recipient.getId(), NotificationType.STOCK,
                title, description, link);
        }
    }

    /**
     * Notifica la aprobación de una orden de compra a Administrativo y Gerencial.
     */
    private void notifyApproved(Long tenantId, PurchaseOrder order) {
        List<User> recipients = userRepository.findByTenantIdAndRoleNameIn(
            tenantId, List.of(MANAGER_ROLE, ADMIN_ROLE));

        if (recipients.isEmpty()) {
            log.warn("No hay usuarios Administrativo/Gerencial para notificar la aprobación "
                + "de la orden {} (tenant {}).", order.getCode(), tenantId);
            return;
        }

        String supplier = order.getSupplierName() != null && !order.getSupplierName().isBlank()
            ? order.getSupplierName()
            : "proveedor sin definir";
        String title = "Orden de compra aprobada";
        String description = "La orden " + order.getCode() + " por $"
            + order.getTotal().setScale(0, java.math.RoundingMode.HALF_UP).toPlainString() + " para " + supplier
            + " fue aprobada y quedó disponible.";
        String link = "/purchase-order-detail/" + order.getId();

        for (User recipient : recipients) {
            notificationService.send(tenantId, recipient.getId(), NotificationType.ORDER,
                title, description, link);
        }
        log.info("Notificación de aprobación de la orden {} enviada a {} usuario(s).",
            order.getCode(), recipients.size());
    }

    private PurchaseOrderResponse toResponse(PurchaseOrder po) {
        var items = po.getItems().stream()
            .map(i -> new PurchaseOrderItemResponse(
                i.getId(), i.getProductId(), i.getProductName(),
                i.getQuantity(), i.getUnitPrice(), i.getTotal()))
            .toList();
        return new PurchaseOrderResponse(
            po.getId(), po.getCode(), po.getSupplierId(), po.getSupplierName(),
            po.getSupplierAddress(), po.getSupplierPhone(), po.getSupplierEmail(),
            po.getDate(), po.getMadeOn(), po.getReceptionDate(),
            po.getStatus().name(), po.getMadeBy(), po.getUserUsername(),
            po.getArea(), po.getPaymentMethod(), po.getTotalProducts(), po.getTotal(),
            po.getApprovedBy(), po.getScheduledDate(), items, po.getCreatedAt(),
            po.getBusinessLineId()
        );
    }
}
