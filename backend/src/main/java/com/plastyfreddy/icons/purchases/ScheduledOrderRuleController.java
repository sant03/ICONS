package com.plastyfreddy.icons.purchases;

import com.plastyfreddy.icons.purchases.dto.CreateScheduledOrderRuleRequest;
import com.plastyfreddy.icons.purchases.dto.ScheduledOrderRuleResponse;
import com.plastyfreddy.icons.purchases.dto.UpdateScheduledTemplateRequest;
import com.plastyfreddy.icons.shared.web.PageResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/scheduled-purchase-orders")
@RequiredArgsConstructor
public class ScheduledOrderRuleController {

    private final ScheduledOrderRuleService ruleService;

    @GetMapping
    @PreAuthorize("hasAuthority('PURCHASE_ORDERS_VIEW')")
    public PageResponse<ScheduledOrderRuleResponse> list(Pageable pageable) {
        return PageResponse.from(ruleService.list(pageable));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PURCHASE_ORDERS_CREATE')")
    public ScheduledOrderRuleResponse create(
            @Valid @RequestBody CreateScheduledOrderRuleRequest request) {
        return ruleService.create(request);
    }

    @PatchMapping("/{id}/toggle")
    @PreAuthorize("hasAuthority('PURCHASE_ORDERS_EDIT')")
    public ScheduledOrderRuleResponse toggle(@PathVariable Long id) {
        return ruleService.toggleActive(id);
    }

    @PatchMapping("/{id}/template")
    @PreAuthorize("hasAuthority('PURCHASE_ORDERS_EDIT')")
    public ScheduledOrderRuleResponse updateTemplate(
            @PathVariable Long id,
            @RequestBody UpdateScheduledTemplateRequest request) {
        return ruleService.updateTemplate(id, request.templateOrderId());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('PURCHASE_ORDER_DELETE')")
    public void delete(@PathVariable Long id) {
        ruleService.delete(id);
    }
}
