package com.danirlg7.core.node;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface LocalTaskQueueRepository extends JpaRepository<LocalTaskQueue, Long> {

    Optional<LocalTaskQueue> findFirstByStatusOrderByCreatedAtAscIdAsc(TaskStatus status);

    List<LocalTaskQueue> findTop20ByOrderByCreatedAtDescIdDesc();

    long countByStatus(TaskStatus status);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE LocalTaskQueue t
               SET t.status = com.danirlg7.core.node.TaskStatus.RUNNING
              WHERE t.id = :id
                AND t.status = com.danirlg7.core.node.TaskStatus.PENDING
            """)
    int claimIfPending(@Param("id") Long id);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE LocalTaskQueue t
               SET t.status = :status,
                   t.completedAt = :completedAt
              WHERE t.id = :id
                AND t.status = com.danirlg7.core.node.TaskStatus.RUNNING
            """)
    int completeTask(
            @Param("id") Long id,
            @Param("status") TaskStatus status,
            @Param("completedAt") Instant completedAt
    );

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE LocalTaskQueue t
               SET t.status = com.danirlg7.core.node.TaskStatus.PENDING,
                   t.completedAt = null
              WHERE t.id = :id
                AND t.status = com.danirlg7.core.node.TaskStatus.RUNNING
            """)
    int requeueIfRunning(@Param("id") Long id);
}
