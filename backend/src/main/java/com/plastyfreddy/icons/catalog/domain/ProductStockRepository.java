package com.plastyfreddy.icons.catalog.domain;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface ProductStockRepository extends JpaRepository<ProductStock, Long> {

    Optional<ProductStock> findByProductIdAndBusinessLineId(Long productId, Long businessLineId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT ps FROM ProductStock ps WHERE ps.productId = :productId AND ps.businessLineId = :businessLineId")
    Optional<ProductStock> findForUpdate(Long productId, Long businessLineId);

    List<ProductStock> findByProductId(Long productId);

    @Query("SELECT COALESCE(SUM(ps.stock), 0) FROM ProductStock ps WHERE ps.productId = :productId")
    int sumStockByProductId(Long productId);

    @Query("SELECT COALESCE(SUM(ps.minStock), 0) FROM ProductStock ps WHERE ps.productId = :productId")
    int sumMinStockByProductId(Long productId);

    void deleteByProductId(Long productId);
}
