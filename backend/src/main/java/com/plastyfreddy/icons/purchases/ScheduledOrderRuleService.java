package com.plastyfreddy.icons.purchases;

import com.plastyfreddy.icons.purchases.domain.*;
import com.plastyfreddy.icons.purchases.dto.CreateScheduledOrderRuleRequest;
import com.plastyfreddy.icons.purchases.dto.ScheduledOrderRuleResponse;
import com.plastyfreddy.icons.shared.businessline.BusinessLineContext;
import com.plastyfreddy.icons.shared.exception.BusinessException;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;

@Service
@RequiredArgsConstructor
public class ScheduledOrderRuleService {

    private final ScheduledOrderRuleRepository ruleRepository;
    private final PurchaseOrderRepository orderRepository;

    @Transactional(readOnly = true)
    public Page<ScheduledOrderRuleResponse> list(Pageable pageable) {
        Long tenantId = TenantContext.require();
        return ruleRepository.findByTenantIdOrderByCreatedAtDesc(tenantId, pageable)
            .map(this::toResponse);
    }

    @Transactional
    public ScheduledOrderRuleResponse create(CreateScheduledOrderRuleRequest request) {
        Long tenantId = TenantContext.require();

        if ((request.supplierName() == null || request.supplierName().isBlank())
            && request.supplierId() == null) {
            throw new BusinessException("Selecciona un proveedor para la programación");
        }

        ScheduledTriggerMode triggerMode = parseTriggerMode(request.triggerMode());
        PurchaseOrder template = resolveTemplate(request.templateOrderId(), tenantId);
        if (triggerMode == ScheduledTriggerMode.SCHEDULE && template == null) {
            throw new BusinessException("Selecciona una orden plantilla para el modo Calendario");
        }

        ScheduledOrderRule rule = ScheduledOrderRule.builder()
            .name(request.name().trim())
            .supplierId(request.supplierId())
            .supplierName(request.supplierName())
            .templateOrderId(template != null ? template.getId() : null)
            .triggerMode(triggerMode)
            .frequency(parseFrequency(request.frequency()))
            .startDate(request.startDate())
            .executionTime(request.executionTime())
            .weekDays(joinWeekDays(request.weekDays()))
            .autoApprove(request.autoApprove() == null || request.autoApprove())
            .notifyEmail(request.notifyEmail() == null || request.notifyEmail())
            .maxBudget(request.maxBudget() != null ? request.maxBudget() : BigDecimal.ZERO)
            .estimatedTotal(template != null && template.getTotal() != null
                ? template.getTotal() : BigDecimal.ZERO)
            .itemsCount(template != null ? template.getItems().size() : 0)
            .active(true)
            .build();

        // tenantId is required before saving; the entity also sets it on @PrePersist
        rule.setTenantId(tenantId);
        rule.setBusinessLineId(request.businessLineId() != null
            ? request.businessLineId() : BusinessLineContext.get());

        return toResponse(ruleRepository.save(rule));
    }

    @Transactional
    public ScheduledOrderRuleResponse toggleActive(Long id) {
        Long tenantId = TenantContext.require();
        ScheduledOrderRule rule = ruleRepository.findByIdAndTenantId(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Programación", id));
        rule.setActive(!rule.isActive());
        return toResponse(rule);
    }

    @Transactional
    public ScheduledOrderRuleResponse updateTemplate(Long id, Long templateOrderId) {
        Long tenantId = TenantContext.require();
        ScheduledOrderRule rule = ruleRepository.findByIdAndTenantId(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Programación", id));

        if (templateOrderId == null) {
            if (rule.getTriggerMode() == ScheduledTriggerMode.SCHEDULE) {
                throw new BusinessException("El modo Calendario requiere una orden plantilla");
            }
            rule.setTemplateOrderId(null);
            rule.setEstimatedTotal(BigDecimal.ZERO);
            rule.setItemsCount(0);
            return toResponse(rule);
        }

        PurchaseOrder template = resolveTemplate(templateOrderId, tenantId);
        rule.setTemplateOrderId(template.getId());
        rule.setEstimatedTotal(template.getTotal() != null ? template.getTotal() : BigDecimal.ZERO);
        rule.setItemsCount(template.getItems().size());
        return toResponse(rule);
    }

    @Transactional
    public void delete(Long id) {
        Long tenantId = TenantContext.require();
        ScheduledOrderRule rule = ruleRepository.findByIdAndTenantId(id, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Programación", id));
        ruleRepository.delete(rule);
    }

    private ScheduledTriggerMode parseTriggerMode(String value) {
        try {
            return ScheduledTriggerMode.valueOf(value.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw new BusinessException("Disparador inválido: " + value);
        }
    }

    private PurchaseOrder resolveTemplate(Long templateOrderId, Long tenantId) {
        if (templateOrderId == null) {
            return null;
        }
        return orderRepository.findByIdAndTenantIdWithItems(templateOrderId, tenantId)
            .orElseThrow(() -> BusinessException.notFound("Orden de compra", templateOrderId));
    }

    private ScheduledFrequency parseFrequency(String value) {
        try {
            return ScheduledFrequency.valueOf(value.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw new BusinessException("Frecuencia inválida: " + value);
        }
    }

    private String joinWeekDays(List<String> weekDays) {
        if (weekDays == null || weekDays.isEmpty()) return null;
        return String.join(",", weekDays);
    }

    private List<String> splitWeekDays(String weekDays) {
        if (weekDays == null || weekDays.isBlank()) return List.of();
        return Arrays.stream(weekDays.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
    }

    private ScheduledOrderRuleResponse toResponse(ScheduledOrderRule r) {
        PurchaseOrder template = r.getTemplateOrderId() != null
            ? orderRepository.findByIdAndTenantId(r.getTemplateOrderId(), r.getTenantId()).orElse(null)
            : null;
        boolean templateMissing =
            r.getTriggerMode() == ScheduledTriggerMode.SCHEDULE && template == null;

        return new ScheduledOrderRuleResponse(
            r.getId(), r.getName(), r.getSupplierId(), r.getSupplierName(),
            r.getTemplateOrderId(), r.getTriggerMode().name(), r.getFrequency().name(),
            r.getStartDate(), r.getExecutionTime(), splitWeekDays(r.getWeekDays()),
            r.isAutoApprove(), r.isNotifyEmail(),
            r.getMaxBudget(), r.getEstimatedTotal(), r.getItemsCount(),
            r.isActive(), r.getLastRunAt(), r.getCreatedAt(),
            template != null ? template.getCode() : null,
            templateMissing,
            r.getBusinessLineId()
        );
    }
}
