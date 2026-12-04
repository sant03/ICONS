package com.plastyfreddy.icons.purchases;

import com.plastyfreddy.icons.purchases.domain.ScheduledOrderRule;
import com.plastyfreddy.icons.purchases.domain.ScheduledOrderRuleRepository;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Job que revisa periódicamente las programaciones activas de todos los tenants
 * y ejecuta las que estén vencidas.
 */
@Component
@RequiredArgsConstructor
@Slf4j
@ConditionalOnProperty(
    name = "icons.scheduling.purchase-orders.enabled",
    havingValue = "true",
    matchIfMissing = true)
public class ScheduledOrderJob {

    private final ScheduledOrderRuleRepository ruleRepository;
    private final ScheduledOrderExecutionService executionService;

    @Scheduled(
        fixedDelayString = "${icons.scheduling.purchase-orders.delay-ms:60000}",
        initialDelayString = "${icons.scheduling.purchase-orders.initial-delay-ms:30000}")
    @SchedulerLock(name = "scheduledOrderJob", lockAtLeastFor = "30s", lockAtMostFor = "5m")
    public void run() {
        List<ScheduledOrderRule> rules;
        try {
            rules = ruleRepository.findByActiveTrue();
        } catch (RuntimeException ex) {
            log.error("No se pudieron consultar las programaciones de órdenes de compra", ex);
            return;
        }

        for (ScheduledOrderRule rule : rules) {
            Long tenantId = rule.getTenantId();
            if (tenantId == null) {
                continue;
            }
            TenantContext.set(tenantId);
            try {
                executionService.executeIfDue(rule.getId());
            } catch (RuntimeException ex) {
                log.error("Error ejecutando la programación {} (tenant {})",
                    rule.getId(), tenantId, ex);
            } finally {
                TenantContext.clear();
            }
        }
    }
}
