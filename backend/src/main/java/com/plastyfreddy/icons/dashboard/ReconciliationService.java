package com.plastyfreddy.icons.dashboard;

import com.plastyfreddy.icons.dashboard.dto.ReconciliationResponse;
import com.plastyfreddy.icons.dashboard.dto.ReconciliationResponse.*;
import com.plastyfreddy.icons.shared.businessline.BusinessLineContext;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.plastyfreddy.icons.shared.exception.BusinessException;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;

@Service
@RequiredArgsConstructor
public class ReconciliationService {

    private final JdbcTemplate jdbc;

    private static final int MAX_DATE_RANGE_DAYS = 366;

    @Transactional(readOnly = true)
    public ReconciliationResponse reconcile(LocalDate from, LocalDate to) {
        if (from.isAfter(to)) {
            throw new BusinessException(HttpStatus.BAD_REQUEST,
                    "La fecha inicial no puede ser posterior a la fecha final");
        }
        if (ChronoUnit.DAYS.between(from, to) > MAX_DATE_RANGE_DAYS) {
            throw new BusinessException(HttpStatus.BAD_REQUEST,
                    "El rango máximo de consulta es de " + MAX_DATE_RANGE_DAYS + " días");
        }

        Long tenantId = TenantContext.require();
        Long blId = BusinessLineContext.get();

        Summary sales = getSalesSummary(tenantId, blId, from, to);
        Summary purchases = getPurchasesSummary(tenantId, blId, from, to);
        OrdersSummary orders = getOrdersSummary(tenantId, blId, from, to);

        BigDecimal netBalance = sales.total().subtract(purchases.total());

        List<DailyRow> daily = getDailyBreakdown(tenantId, blId, from, to);

        return new ReconciliationResponse(
            from.toString(), to.toString(),
            sales, purchases, orders, netBalance, daily
        );
    }

    private Summary getSalesSummary(Long tenantId, Long blId, LocalDate from, LocalDate to) {
        String blFilter = blId != null ? "AND business_line_id = ? " : "";
        List<Object> params = new ArrayList<>(List.of(tenantId, from, to));
        if (blId != null) params.add(blId);

        return jdbc.queryForObject(
            "SELECT " +
            "COUNT(CASE WHEN cancelled_at IS NULL THEN 1 END) AS cnt, " +
            "COALESCE(SUM(CASE WHEN cancelled_at IS NULL THEN total END), 0) AS total, " +
            "COUNT(CASE WHEN cancelled_at IS NOT NULL THEN 1 END) AS cancelled_cnt, " +
            "COALESCE(SUM(CASE WHEN cancelled_at IS NOT NULL THEN total END), 0) AS cancelled_total " +
            "FROM sales " +
            "WHERE tenant_id = ? AND DATE(date) BETWEEN ? AND ? " + blFilter,
            (rs, rowNum) -> new Summary(
                rs.getLong("cnt"),
                rs.getBigDecimal("total"),
                rs.getLong("cancelled_cnt"),
                rs.getBigDecimal("cancelled_total")
            ),
            params.toArray()
        );
    }

    private Summary getPurchasesSummary(Long tenantId, Long blId, LocalDate from, LocalDate to) {
        String blFilter = blId != null ? "AND business_line_id = ? " : "";
        List<Object> params = new ArrayList<>(List.of(tenantId, from, to));
        if (blId != null) params.add(blId);

        return jdbc.queryForObject(
            "SELECT " +
            "COUNT(CASE WHEN cancelled_at IS NULL THEN 1 END) AS cnt, " +
            "COALESCE(SUM(CASE WHEN cancelled_at IS NULL THEN total END), 0) AS total, " +
            "COUNT(CASE WHEN cancelled_at IS NOT NULL THEN 1 END) AS cancelled_cnt, " +
            "COALESCE(SUM(CASE WHEN cancelled_at IS NOT NULL THEN total END), 0) AS cancelled_total " +
            "FROM purchases " +
            "WHERE tenant_id = ? AND DATE(date) BETWEEN ? AND ? " + blFilter,
            (rs, rowNum) -> new Summary(
                rs.getLong("cnt"),
                rs.getBigDecimal("total"),
                rs.getLong("cancelled_cnt"),
                rs.getBigDecimal("cancelled_total")
            ),
            params.toArray()
        );
    }

    private OrdersSummary getOrdersSummary(Long tenantId, Long blId, LocalDate from, LocalDate to) {
        String blFilter = blId != null ? "AND business_line_id = ? " : "";
        List<Object> params = new ArrayList<>(List.of(tenantId, from, to));
        if (blId != null) params.add(blId);

        return jdbc.queryForObject(
            "SELECT " +
            "COUNT(*) AS cnt, " +
            "COALESCE(SUM(total_amount), 0) AS total, " +
            "COUNT(CASE WHEN status = 'PENDING' THEN 1 END) AS pending_cnt, " +
            "COUNT(CASE WHEN status = 'COMPLETED' THEN 1 END) AS completed_cnt, " +
            "COUNT(CASE WHEN status = 'CANCELLED' THEN 1 END) AS cancelled_cnt " +
            "FROM customer_orders " +
            "WHERE tenant_id = ? AND DATE(date) BETWEEN ? AND ? " + blFilter,
            (rs, rowNum) -> new OrdersSummary(
                rs.getLong("cnt"),
                rs.getBigDecimal("total"),
                rs.getLong("pending_cnt"),
                rs.getLong("completed_cnt"),
                rs.getLong("cancelled_cnt")
            ),
            params.toArray()
        );
    }

    private List<DailyRow> getDailyBreakdown(Long tenantId, Long blId, LocalDate from, LocalDate to) {
        String blFilter = blId != null ? "AND business_line_id = ? " : "";
        var map = new LinkedHashMap<String, DailyRow>();

        for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) {
            String ds = d.toString();
            map.put(ds, new DailyRow(ds, BigDecimal.ZERO, 0, BigDecimal.ZERO, 0, BigDecimal.ZERO, 0, BigDecimal.ZERO));
        }

        List<Object> salesParams = new ArrayList<>(List.of(tenantId, from, to));
        if (blId != null) salesParams.add(blId);

        jdbc.query(
            "SELECT DATE(date) AS d, COALESCE(SUM(total), 0) AS total, COUNT(*) AS cnt " +
            "FROM sales " +
            "WHERE tenant_id = ? AND DATE(date) BETWEEN ? AND ? AND cancelled_at IS NULL " + blFilter +
            "GROUP BY DATE(date)",
            rs -> {
                String d = rs.getString("d");
                DailyRow existing = map.get(d);
                if (existing != null) {
                    map.put(d, new DailyRow(d, rs.getBigDecimal("total"), rs.getLong("cnt"),
                        existing.purchasesTotal(), existing.purchasesCount(),
                        existing.ordersTotal(), existing.ordersCount(),
                        rs.getBigDecimal("total").subtract(existing.purchasesTotal())));
                }
            },
            salesParams.toArray()
        );

        List<Object> purchasesParams = new ArrayList<>(List.of(tenantId, from, to));
        if (blId != null) purchasesParams.add(blId);

        jdbc.query(
            "SELECT DATE(date) AS d, COALESCE(SUM(total), 0) AS total, COUNT(*) AS cnt " +
            "FROM purchases " +
            "WHERE tenant_id = ? AND DATE(date) BETWEEN ? AND ? AND cancelled_at IS NULL " + blFilter +
            "GROUP BY DATE(date)",
            rs -> {
                String d = rs.getString("d");
                DailyRow existing = map.get(d);
                if (existing != null) {
                    map.put(d, new DailyRow(d, existing.salesTotal(), existing.salesCount(),
                        rs.getBigDecimal("total"), rs.getLong("cnt"),
                        existing.ordersTotal(), existing.ordersCount(),
                        existing.salesTotal().subtract(rs.getBigDecimal("total"))));
                }
            },
            purchasesParams.toArray()
        );

        List<Object> ordersParams = new ArrayList<>(List.of(tenantId, from, to));
        if (blId != null) ordersParams.add(blId);

        jdbc.query(
            "SELECT DATE(date) AS d, COALESCE(SUM(total_amount), 0) AS total, COUNT(*) AS cnt " +
            "FROM customer_orders " +
            "WHERE tenant_id = ? AND DATE(date) BETWEEN ? AND ? AND status <> 'CANCELLED' " + blFilter +
            "GROUP BY DATE(date)",
            rs -> {
                String d = rs.getString("d");
                DailyRow existing = map.get(d);
                if (existing != null) {
                    map.put(d, new DailyRow(d, existing.salesTotal(), existing.salesCount(),
                        existing.purchasesTotal(), existing.purchasesCount(),
                        rs.getBigDecimal("total"), rs.getLong("cnt"),
                        existing.salesTotal().subtract(existing.purchasesTotal())));
                }
            },
            ordersParams.toArray()
        );

        return new ArrayList<>(map.values());
    }
}
