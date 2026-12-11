package com.danirlg7.core.scheduler;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DailyRoutineRepository extends JpaRepository<DailyRoutine, Long> {

    List<DailyRoutine> findAllByOrderByActiveDescTargetTimeAscIdAsc();

    List<DailyRoutine> findByActiveTrueOrderByTargetTimeAscIdAsc();
}
