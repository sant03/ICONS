package com.plastyfreddy.icons.purchases;

import com.plastyfreddy.icons.auth.domain.User;
import com.plastyfreddy.icons.auth.domain.UserRepository;
import com.plastyfreddy.icons.catalog.domain.Product;
import com.plastyfreddy.icons.catalog.domain.ProductRepository;
import com.plastyfreddy.icons.notifications.NotificationService;
import com.plastyfreddy.icons.notifications.domain.NotificationType;
import com.plastyfreddy.icons.purchases.domain.PurchaseOrder;
import com.plastyfreddy.icons.purchases.domain.PurchaseOrderItem;
import com.plastyfreddy.icons.purchases.domain.PurchaseOrderRepository;
import com.plastyfreddy.icons.purchases.domain.PurchaseOrderStatus;
import com.plastyfreddy.icons.purchases.domain.ScheduledFrequency;
import com.plastyfreddy.icons.purchases.domain.ScheduledOrderRule;
import com.plastyfreddy.icons.purchases.domain.ScheduledOrderRuleRepository;
import com.plastyfreddy.icons.purchases.domain.ScheduledTriggerMode;
import com.plastyfreddy.icons.sequence.SequenceService;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import com.plastyfreddy.icons.suppliers.domain.Supplier;
import com.plastyfreddy.icons.suppliers.domain.SupplierRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * Ejecuta las programaciones de órdenes de compra. Se invoca desde
 * {@link ScheduledOrderJob}, que establece el tenant del contexto antes de llamar.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ScheduledOrderExecutionService {

    private static final DateTimeFormatter TIME_FORMAT = DateTimeFormatter.ofPattern("H:mm");
    private static final String SYSTEM_USER = "SYSTEM";
    private static final String MANAGER_ROLE = "gerencial";
    private static final String ADMIN_ROLE = "administrativo";
    private static final List<PurchaseOrderStatus> OPEN_ORDER_STATUSES =
        List.of(PurchaseOrderStatus.DISPONIBLE, PurchaseOrderStatus.PENDIENTE);

    private final ScheduledOrderRuleRepository ruleRepository;
    private final PurchaseOrderRepository orderRepository;
    private final ProductRepository productRepository;
    private final SupplierRepository supplierRepository;
    private final UserRepository userRepository;
    private final SequenceService sequenceService;
    private final NotificationService notificationService;

    /**
     * Evalúa si la regla debe ejecutarse ahora y, de ser así, genera la orden.
     *
     * @return {@code true} si se generó una orden de compra.
     */
    @Transactional
    public boolean executeIfDue(Long ruleId) {
        Long tenantId = TenantContext.require();
        ScheduledOrderRule rule = ruleRepository.findById(ruleId).orElse(null);
        if (rule == null || !rule.isActive()) {
            return false;
        }
        if (!tenantId.equals(rule.getTenantId())) {
            return false;
        }

        ZonedDateTime now = ZonedDateTime.now();
        if (!timeWindowOpen(rule, now) || ranToday(rule, now)) {
            return false;
        }

        PurchaseOrder template = loadTemplate(rule, tenantId);
        List<ItemDraft> drafts = buildItems(rule, tenantId, template);
        if (drafts.isEmpty()) {
            // Sin productos candidatos: no se marca la ejecución para que los
            // modos Stock/Híbrido puedan reintentar cuando cambie el inventario.
            log.debug("Programación '{}' sin ítems candidatos (tenant {}).", rule.getName(), tenantId);
            return false;
        }

        // Opción 2: omitir productos ya cubiertos por órdenes abiertas.
        drafts = filterProductsCoveredByOpenOrders(tenantId, drafts);
        if (drafts.isEmpty()) {
            log.debug("Programación '{}': todos los productos ya están cubiertos por órdenes abiertas (tenant {}).",
                rule.getName(), tenantId);
            return false;
        }

        Instant lastRun = rule.getLastRunAt();
        boolean stockReady = lastRun == null
            || lastRun.isBefore(now.toInstant().minus(Duration.ofHours(24)));
        boolean calendarDue = calendarMatches(rule, now.toLocalDate());

        // Híbrido respeta el calendario (frecuencia/días) y filtra por stock bajo,
        // evitando órdenes repetidas mientras el stock siga por debajo del umbral.
        boolean due = switch (rule.getTriggerMode()) {
            case SCHEDULE, HYBRID -> calendarDue;
            case STOCK -> stockReady;
        };
        if (!due) {
            return false;
        }

        // Opción 3: no generar si esta regla ya tiene una orden abierta.
        // No se marca lastRunAt para que pueda generar apenas se cierre la orden.
        if (orderRepository.existsByTenantIdAndScheduledRuleIdAndStatusIn(
                tenantId, rule.getId(), OPEN_ORDER_STATUSES)) {
            log.debug("Programación '{}' omitida: ya existe una orden abierta generada por esta regla (tenant {}).",
                rule.getName(), tenantId);
            return false;
        }

        // Se registra el intento para respetar la ventana diaria / cooldown de 24h.
        rule.setLastRunAt(now.toInstant());

        BigDecimal total = drafts.stream()
            .map(d -> d.unitPrice().multiply(BigDecimal.valueOf(d.quantity())))
            .reduce(BigDecimal.ZERO, BigDecimal::add);

        // Refleja en la tarjeta de la programación el requerimiento actual.
        if (isStockDriven(rule)) {
            rule.setEstimatedTotal(total);
            rule.setItemsCount(drafts.size());
        }

        BigDecimal maxBudget = rule.getMaxBudget();
        if (maxBudget != null && maxBudget.signum() > 0 && total.compareTo(maxBudget) > 0) {
            log.warn("Programación '{}' omitida: total {} supera el presupuesto máximo {} (tenant {}).",
                rule.getName(), total, maxBudget, tenantId);
            notifyBudgetExceeded(rule, tenantId, total, maxBudget, drafts.size());
            return false;
        }

        PurchaseOrder order = buildOrder(rule, tenantId, template, drafts, now.toLocalDate());

        if (rule.getFrequency() == ScheduledFrequency.ONCE) {
            rule.setActive(false);
        }

        notifyPurchaseOrderAudience(rule, tenantId, order);

        log.info("Programación '{}' generó la orden {} por {} (tenant {}).",
            rule.getName(), order.getCode(), order.getTotal(), tenantId);
        return true;
    }

    // ── Planificación ─────────────────────────────────────────

    private boolean timeWindowOpen(ScheduledOrderRule rule, ZonedDateTime now) {
        LocalDate today = now.toLocalDate();
        if (rule.getStartDate() == null || today.isBefore(rule.getStartDate())) {
            return false;
        }
        return !now.toLocalTime().isBefore(parseExecutionTime(rule.getExecutionTime()));
    }

    private boolean ranToday(ScheduledOrderRule rule, ZonedDateTime now) {
        Instant lastRun = rule.getLastRunAt();
        if (lastRun == null) {
            return false;
        }
        Instant startOfToday = now.toLocalDate().atStartOfDay(now.getZone()).toInstant();
        return !lastRun.isBefore(startOfToday);
    }

    private boolean calendarMatches(ScheduledOrderRule rule, LocalDate today) {
        return switch (rule.getFrequency()) {
            case ONCE, DAILY -> true;
            case WEEKLY -> matchesWeekDay(rule, today);
            case BIWEEKLY -> matchesWeekDay(rule, today)
                && Math.floorMod(ChronoUnit.WEEKS.between(rule.getStartDate(), today), 2) == 0;
            case MONTHLY -> today.getDayOfMonth() == effectiveMonthlyDay(rule.getStartDate(), today);
        };
    }

    private boolean matchesWeekDay(ScheduledOrderRule rule, LocalDate today) {
        List<String> days = splitWeekDays(rule.getWeekDays());
        if (days.isEmpty()) {
            return today.getDayOfWeek() == rule.getStartDate().getDayOfWeek();
        }
        return days.contains(letterFor(today.getDayOfWeek()));
    }

    private int effectiveMonthlyDay(LocalDate startDate, LocalDate today) {
        return Math.min(startDate.getDayOfMonth(), today.lengthOfMonth());
    }

    private String letterFor(DayOfWeek day) {
        return switch (day) {
            case MONDAY -> "L";
            case TUESDAY -> "M";
            case WEDNESDAY -> "X";
            case THURSDAY -> "J";
            case FRIDAY -> "V";
            case SATURDAY -> "S";
            case SUNDAY -> "D";
        };
    }

    private List<String> splitWeekDays(String weekDays) {
        if (weekDays == null || weekDays.isBlank()) {
            return List.of();
        }
        List<String> result = new ArrayList<>();
        for (String part : weekDays.split(",")) {
            String trimmed = part.trim().toUpperCase();
            if (!trimmed.isEmpty()) {
                result.add(trimmed);
            }
        }
        return result;
    }

    private LocalTime parseExecutionTime(String raw) {
        if (raw == null || raw.isBlank()) {
            return LocalTime.of(8, 0);
        }
        try {
            return LocalTime.parse(raw.trim(), TIME_FORMAT);
        } catch (RuntimeException ex) {
            return LocalTime.of(8, 0);
        }
    }

    private boolean isStockDriven(ScheduledOrderRule rule) {
        return rule.getTriggerMode() == ScheduledTriggerMode.STOCK
            || rule.getTriggerMode() == ScheduledTriggerMode.HYBRID;
    }

    // ── Generación de la orden ────────────────────────────────

    /**
     * The unit side of a package/unit link (Und linked to a Pqt) is replenished
     * by opening packages, never by buying it. Entering it in an order would
     * duplicate cost and stock.
     */
    private boolean isLinkedUnitVariant(Product product) {
        return product.getLinkedProductId() != null && product.getUnitsPerPackage() == null;
    }

    private List<ItemDraft> buildItems(ScheduledOrderRule rule, Long tenantId, PurchaseOrder template) {
        boolean stockDriven = isStockDriven(rule);

        if (template != null && !template.getItems().isEmpty()) {
            List<ItemDraft> drafts = new ArrayList<>();
            for (PurchaseOrderItem item : template.getItems()) {
                Product product = productRepository
                    .findByIdAndTenantIdAndDeletedAtIsNull(item.getProductId(), tenantId)
                    .orElse(null);
                if (product == null) {
                    continue; // producto eliminado: no se puede volver a comprar
                }
                // Las unidades vinculadas a un paquete se reponen abriendo
                // paquetes, no comprándolas: nunca entran a una orden.
                if (isLinkedUnitVariant(product)) {
                    continue;
                }
                if (stockDriven && product.getStock() > product.getMinStock()) {
                    continue;
                }

                // Stock/Híbrido piden el déficit hasta el mínimo de compra;
                // Calendario conserva la cantidad definida en la plantilla.
                int quantity = stockDriven
                    ? Math.max(product.getMinPurchase() - product.getStock(), 1)
                    : Math.max(item.getQuantity(), 1);

                drafts.add(new ItemDraft(
                    product.getId(),
                    product.getReference(),
                    quantity,
                    currentPurchasePrice(product)
                ));
            }
            return drafts;
        }

        // Sin plantilla: solo el modo stock/híbrido puede deducir los ítems.
        if (!stockDriven) {
            return List.of();
        }

        List<Product> lowStock = productRepository.findLowStockByTenantId(tenantId);

        List<ItemDraft> drafts = new ArrayList<>();
        for (Product product : lowStock) {
            if (isLinkedUnitVariant(product)) {
                continue;
            }
            int deficit = Math.max(product.getMinPurchase() - product.getStock(), 1);
            drafts.add(new ItemDraft(
                product.getId(),
                product.getReference(),
                deficit,
                currentPurchasePrice(product)
            ));
        }
        return drafts;
    }

    private BigDecimal currentPurchasePrice(Product product) {
        return product.getPurchasePrice() != null ? product.getPurchasePrice() : BigDecimal.ZERO;
    }

    /**
     * Opción 2: excluye productos que ya están en órdenes abiertas
     * (DISPONIBLE/PENDIENTE), evitando pedir dos veces lo mismo.
     */
    private List<ItemDraft> filterProductsCoveredByOpenOrders(Long tenantId, List<ItemDraft> drafts) {
        List<Long> coveredIds = orderRepository.findProductIdsInOpenOrders(tenantId, OPEN_ORDER_STATUSES);
        if (coveredIds.isEmpty()) {
            return drafts;
        }
        Set<Long> covered = new HashSet<>(coveredIds);
        return drafts.stream()
            .filter(d -> !covered.contains(d.productId()))
            .toList();
    }

    private PurchaseOrder loadTemplate(ScheduledOrderRule rule, Long tenantId) {
        if (rule.getTemplateOrderId() == null) {
            return null;
        }
        return orderRepository.findByIdAndTenantIdWithItems(rule.getTemplateOrderId(), tenantId)
            .orElseGet(() -> {
                log.warn("Programación '{}': la orden plantilla {} no existe (tenant {}).",
                    rule.getName(), rule.getTemplateOrderId(), tenantId);
                return null;
            });
    }

    private PurchaseOrder buildOrder(ScheduledOrderRule rule, Long tenantId, PurchaseOrder template,
                                     List<ItemDraft> drafts, LocalDate today) {
        SupplierInfo supplier = resolveSupplier(rule, tenantId, template);

        PurchaseOrder order = PurchaseOrder.builder()
            .code(sequenceService.nextCode("PURCHASE_ORDER"))
            .supplierId(supplier.id())
            .supplierName(supplier.name())
            .supplierAddress(supplier.address())
            .supplierPhone(supplier.phone())
            .supplierEmail(supplier.email())
            .date(today)
            .madeOn(today)
            .receptionDate(today.plusDays(7))
            .status(rule.isAutoApprove() ? PurchaseOrderStatus.DISPONIBLE : PurchaseOrderStatus.PENDIENTE)
            .madeBy("Sistema Automático")
            .userUsername(SYSTEM_USER)
            .area("Compras")
            .paymentMethod(template != null && template.getPaymentMethod() != null
                ? template.getPaymentMethod()
                : "Transferencia")
            .approvedBy(rule.isAutoApprove() ? "SISTEMA" : null)
            .scheduledDate(today)
            .scheduledRuleId(rule.getId())
            .build();

        BigDecimal total = BigDecimal.ZERO;
        int totalProducts = 0;
        for (ItemDraft draft : drafts) {
            BigDecimal lineTotal = draft.unitPrice().multiply(BigDecimal.valueOf(draft.quantity()));
            order.addItem(PurchaseOrderItem.builder()
                .productId(draft.productId())
                .productName(draft.productName())
                .quantity(draft.quantity())
                .unitPrice(draft.unitPrice())
                .total(lineTotal)
                .build());
            total = total.add(lineTotal);
            totalProducts += draft.quantity();
        }

        order.setTotal(total);
        order.setTotalProducts(totalProducts);
        order.setBusinessLineId(rule.getBusinessLineId());
        return orderRepository.save(order);
    }

    private SupplierInfo resolveSupplier(ScheduledOrderRule rule, Long tenantId, PurchaseOrder template) {
        if (rule.getSupplierId() != null) {
            Optional<Supplier> supplier = supplierRepository
                .findByIdAndTenantIdAndDeletedAtIsNull(rule.getSupplierId(), tenantId);
            if (supplier.isPresent()) {
                Supplier s = supplier.get();
                return new SupplierInfo(s.getId(), s.getName(), s.getAddress(), s.getPhone(), s.getEmail());
            }
        }
        if (template != null) {
            return new SupplierInfo(
                template.getSupplierId(),
                template.getSupplierName(),
                template.getSupplierAddress(),
                template.getSupplierPhone(),
                template.getSupplierEmail()
            );
        }
        String name = rule.getSupplierName() != null && !rule.getSupplierName().isBlank()
            ? rule.getSupplierName()
            : "Proveedor no definido";
        return new SupplierInfo(rule.getSupplierId(), name, null, null, null);
    }

    private void notifyPurchaseOrderAudience(ScheduledOrderRule rule, Long tenantId, PurchaseOrder order) {
        boolean requiresApproval = !rule.isAutoApprove();

        // Las órdenes pendientes de aprobación siempre notifican porque requieren
        // una acción del usuario; las ya aprobadas respetan "Notificar al Generar".
        if (!rule.isNotifyEmail() && !requiresApproval) {
            log.info("Programación '{}': notificación omitida (orden auto-aprobada y "
                + "'Notificar al Generar' desactivado).", rule.getName());
            return;
        }

        // Aprobación pendiente: solo Gerencial.
        // Orden aprobada/generada: Administrativo y Gerencial.
        List<String> roles = requiresApproval
            ? List.of(MANAGER_ROLE)
            : List.of(MANAGER_ROLE, ADMIN_ROLE);
        List<User> recipients = userRepository.findByTenantIdAndRoleNameIn(tenantId, roles);
        if (recipients.isEmpty()) {
            log.warn("Programación '{}': no hay usuarios {} a quién notificar (tenant {}).",
                rule.getName(), String.join("/", roles), tenantId);
            return;
        }

        String supplier = order.getSupplierName() != null && !order.getSupplierName().isBlank()
            ? order.getSupplierName()
            : "proveedor sin definir";
        String link = "/purchase-order-detail/" + order.getId();

        String title;
        String description;
        if (requiresApproval) {
            title = "Orden de compra pendiente de aprobación";
            description = "La programación '" + rule.getName() + "' generó la orden "
                + order.getCode() + " por $" + order.getTotal().setScale(0, java.math.RoundingMode.HALF_UP).toPlainString()
                + " para " + supplier + ". Requiere aprobación gerencial para continuar.";
        } else {
            title = "Orden de compra aprobada";
            description = "La programación '" + rule.getName() + "' generó y aprobó "
                + "automáticamente la orden " + order.getCode() + " por $"
                + order.getTotal().setScale(0, java.math.RoundingMode.HALF_UP).toPlainString() + " para " + supplier + ".";
        }

        for (User recipient : recipients) {
            notificationService.send(tenantId, recipient.getId(), NotificationType.ORDER,
                title, description, link);
        }
        log.info("Programación '{}': notificación enviada a {} usuario(s) con roles {}.",
            rule.getName(), recipients.size(), String.join("/", roles));
    }

    /**
     * Avisa a Administrativo y Gerencial cuando una orden automática se omite
     * porque el total requerido supera el tope de presupuesto.
     */
    private void notifyBudgetExceeded(ScheduledOrderRule rule, Long tenantId,
                                      BigDecimal total, BigDecimal maxBudget, int itemsCount) {
        List<String> roles = List.of(MANAGER_ROLE, ADMIN_ROLE);
        List<User> recipients = userRepository.findByTenantIdAndRoleNameIn(tenantId, roles);
        if (recipients.isEmpty()) {
            log.warn("Programación '{}': no hay usuarios {} para avisar del presupuesto excedido (tenant {}).",
                rule.getName(), String.join("/", roles), tenantId);
            return;
        }

        String title = "Orden automática no generada por presupuesto";
        String description = "La programación '" + rule.getName() + "' no generó la orden de "
            + itemsCount + " producto(s): el total estimado $" + total.setScale(0, java.math.RoundingMode.HALF_UP).toPlainString()
            + " supera el tope de $" + maxBudget.setScale(0, java.math.RoundingMode.HALF_UP).toPlainString()
            + ". Ajusta el tope de presupuesto o el umbral de stock.";
        String link = "/purchase-orders";

        for (User recipient : recipients) {
            notificationService.send(tenantId, recipient.getId(), NotificationType.ALERT,
                title, description, link);
        }
        log.info("Programación '{}': aviso de presupuesto excedido enviado a {} usuario(s).",
            rule.getName(), recipients.size());
    }

    private record ItemDraft(Long productId, String productName, int quantity, BigDecimal unitPrice) {}

    private record SupplierInfo(Long id, String name, String address, String phone, String email) {}
}
