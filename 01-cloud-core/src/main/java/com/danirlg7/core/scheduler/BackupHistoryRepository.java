package com.danirlg7.core.scheduler;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface BackupHistoryRepository extends JpaRepository<BackupHistory, Long> {

    List<BackupHistory> findTop5ByOrderByCreatedAtDescIdDesc();
}
