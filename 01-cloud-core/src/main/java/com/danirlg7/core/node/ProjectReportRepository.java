package com.danirlg7.core.node;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ProjectReportRepository extends JpaRepository<ProjectReport, Long> {
    List<ProjectReport> findTop10ByOrderByCreatedAtDescIdDesc();
}
