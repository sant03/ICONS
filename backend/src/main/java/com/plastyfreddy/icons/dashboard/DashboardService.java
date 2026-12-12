package com.plastyfreddy.icons.dashboard;

import com.plastyfreddy.icons.dashboard.dto.DashboardStatsResponse;
import com.plastyfreddy.icons.dashboard.dto.DashboardStatsResponse.*;
import com.plastyfreddy.icons.shared.businessline.BusinessLineContext;
import com.plastyfreddy.icons.shared.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class DashboardService {

    private final JdbcTemplate jdbc;

    @Transactional(readOnly = true)
    public DashboardStatsResponse getStats() {
        Long tenantId = TenantContext.require();
        Long blId = BusinessLineContext.get();
        LocalDate today = LocalDate.now(ZoneId.of("America/Bogota"));

        SalesToday salesToday = getSalesToday(tenantId, blId, today);
        StockAlert stockAlert = getStockAlert(tenantId, blId);
        long pendingOrders = getPendingOrders(tenantId, blId);
        long newCustomers = getNewCustomersThisMonth(tenantId, today);
        List<RecentTransaction> transactions = getRecentTransactions(tenantId, blId);

        return new DashboardStatsResponse(
            salesToday, stockAlert, pendingOrders, newCustomers, transactions
        );
    }

    private SalesToday getSalesToday(Long tenantId, Long blId, LocalDate today) {
        String blFilter = blId != null ? "AND business_line_id = ? " : "";
        List<Object> params = new ArrayList<>();
        params.add(tenantId); params.add(today);
        if (blId != null) params.add(blId);
        params.add(tenantId); params.add(today);
        if (blId != null) params.add(blId);

        return jdbc.queryForObject(
            "SELECT COALESCE(SUM(total), 0) AS total, COUNT(*) AS cnt FROM (" +
            "  SELECT total FROM sales " +
            "  WHERE tenant_id = ? AND DATE(date) = ? AND cancelled_at IS NULL " + blFilter +
            "  UNION ALL " +
            "  SELECT total_amount AS total FROM customer_orders " +
            "  WHERE tenant_id = ? AND DATE(date) = ? AND status != 'CANCELLED' " + blFilter +
            ") combined",
            (rs, rowNum) -> new SalesToday(
                rs.getBigDecimal("total"),
                rs.getLong("cnt")
            ),
            params.toArray()
        );
    }

    private StockAlert getStockAlert(Long tenantId, Long blId) {
        if (blId != null) {
            // Stock is tracked per business line (product_stock) since V35; products.business_line_id no longer exists.
            return jdbc.queryForObject(
                "SELECT " +
                "COUNT(CASE WHEN ps.stock = 0 AND p.blocked = FALSE THEN 1 END) AS out_of_stock, " +
                "COUNT(CASE WHEN ps.stock > 0 AND ps.stock <= ps.min_stock AND p.blocked = FALSE THEN 1 END) AS low_stock " +
                "FROM product_stock ps " +
                "JOIN products p ON p.id = ps.product_id " +
                "WHERE p.tenant_id = ? AND p.deleted_at IS NULL AND ps.business_line_id = ?",
                (rs, rowNum) -> new StockAlert(
                    rs.getLong("out_of_stock"),
                    rs.getLong("low_stock")
                ),
                tenantId, blId
            );
        }

        return jdbc.queryForObject(
            "SELECT " +
            "COUNT(CASE WHEN stock = 0 AND blocked = FALSE THEN 1 END) AS out_of_stock, " +
            "COUNT(CASE WHEN stock > 0 AND stock <= min_stock AND blocked = FALSE THEN 1 END) AS low_stock " +
            "FROM products " +
            "WHERE tenant_id = ? AND deleted_at IS NULL",
            (rs, rowNum) -> new StockAlert(
                rs.getLong("out_of_stock"),
                rs.getLong("low_stock")
            ),
            tenantId
        );
    }

    private long getPendingOrders(Long tenantId, Long blId) {
        String blFilter = blId != null ? "AND business_line_id = ? " : "";
        List<Object> params = new ArrayList<>(List.of(tenantId));
        if (blId != null) params.add(blId);

        Long count = jdbc.queryForObject(
            "SELECT COUNT(*) FROM customer_orders WHERE tenant_id = ? AND status = 'PENDING' " + blFilter,
            Long.class,
            params.toArray()
        );
        return count != null ? count : 0;
    }

    private long getNewCustomersThisMonth(Long tenantId, LocalDate today) {
        LocalDate firstOfMonth = today.withDayOfMonth(1);
        Long count = jdbc.queryForObject(
            """
            SELECT COUNT(*) FROM customers
            WHERE tenant_id = ? AND deleted_at IS NULL AND DATE(created_at) >= ?
            """,
            Long.class,
            tenantId, firstOfMonth
        );
        return count != null ? count : 0;
    }

    private List<RecentTransaction> getRecentTransactions(Long tenantId, Long blId) {
        String blFilter = blId != null ? "AND business_line_id = ? " : "";
        List<Object> salesParams = new ArrayList<>(List.of(tenantId));
        if (blId != null) salesParams.add(blId);
        List<Object> purchasesParams = new ArrayList<>(List.of(tenantId));
        if (blId != null) purchasesParams.add(blId);

        List<RecentTransaction> sales = jdbc.query(
            "SELECT code, 'Ventas' AS module, CONCAT('Venta a ', customer_name) AS description, " +
            "CASE WHEN cancelled_at IS NOT NULL THEN 'Cancelado' " +
            "WHEN payment_status = 'PAGADO' THEN 'Completado' " +
            "ELSE 'Pendiente' END AS status, " +
            "total, DATE(date) AS tx_date, customer_name " +
            "FROM sales WHERE tenant_id = ? " + blFilter +
            "ORDER BY created_at DESC LIMIT 5",
            (rs, rowNum) -> new RecentTransaction(
                rs.getString("code"), rs.getString("module"),
                rs.getString("description"), rs.getString("status"),
                rs.getBigDecimal("total"), rs.getString("tx_date"),
                rs.getString("customer_name")
            ),
            salesParams.toArray()
        );

        List<RecentTransaction> purchases = jdbc.query(
            "SELECT code, 'Compras' AS module, CONCAT('Compra a ', supplier_name) AS description, " +
            "CASE WHEN cancelled_at IS NOT NULL THEN 'Cancelado' ELSE 'Completado' END AS status, " +
            "total, DATE(date) AS tx_date, supplier_name AS client " +
            "FROM purchases WHERE tenant_id = ? " + blFilter +
            "ORDER BY created_at DESC LIMIT 5",
            (rs, rowNum) -> new RecentTransaction(
                rs.getString("code"), rs.getString("module"),
                rs.getString("description"), rs.getString("status"),
                rs.getBigDecimal("total"), rs.getString("tx_date"),
                rs.getString("client")
            ),
            purchasesParams.toArray()
        );

        List<Object> ordersParams = new ArrayList<>(List.of(tenantId));
        if (blId != null) ordersParams.add(blId);

        List<RecentTransaction> orders = jdbc.query(
            "SELECT code, 'Pedidos' AS module, CONCAT('Pedido de ', customer_name) AS description, " +
            "CASE WHEN status = 'CANCELLED' THEN 'Cancelado' " +
            "WHEN status = 'COMPLETED' THEN 'Completado' " +
            "ELSE 'Pendiente' END AS status, " +
            "total_amount AS total, DATE(date) AS tx_date, customer_name AS client " +
            "FROM customer_orders WHERE tenant_id = ? " + blFilter +
            "ORDER BY created_at DESC LIMIT 5",
            (rs, rowNum) -> new RecentTransaction(
                rs.getString("code"), rs.getString("module"),
                rs.getString("description"), rs.getString("status"),
                rs.getBigDecimal("total"), rs.getString("tx_date"),
                rs.getString("client")
            ),
            ordersParams.toArray()
        );

        var all = new ArrayList<>(sales);
        all.addAll(purchases);
        all.addAll(orders);
        all.sort((a, b) -> b.date().compareTo(a.date()));
        return all.size() > 10 ? all.subList(0, 10) : all;
    }
}
