package com.plastyfreddy.icons.dashboard;

import com.plastyfreddy.icons.dashboard.dto.DashboardStatsResponse;
import com.plastyfreddy.icons.dashboard.dto.ReconciliationResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

@RestController
@RequestMapping("/dashboard")
@RequiredArgsConstructor
public class DashboardController {

    private final DashboardService dashboardService;
    private final ReconciliationService reconciliationService;

    @GetMapping("/stats")
    @PreAuthorize("hasAuthority('DASHBOARD_VIEW')")
    public DashboardStatsResponse getStats() {
        return dashboardService.getStats();
    }

    @GetMapping("/reconciliation")
    @PreAuthorize("hasAuthority('DASHBOARD_VIEW')")
    public ReconciliationResponse getReconciliation(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return reconciliationService.reconcile(from, to);
    }
}
