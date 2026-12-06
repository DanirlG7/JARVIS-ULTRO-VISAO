package com.danirlg7.core.scheduler;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface DailyEventInboxRepository extends JpaRepository<DailyEventInbox, Long> {

    boolean existsBySourceAndCategory(String source, String category);

    Optional<DailyEventInbox> findFirstBySourceAndCategoryOrderByIdDesc(String source, String category);

    List<DailyEventInbox> findTop20BySourceInOrderByIdDesc(Collection<String> sources);

    List<DailyEventInbox> findBySourceNotInOrderByAcknowledgedAscIdDesc(Collection<String> excludedSources);

    List<DailyEventInbox> findBySourceNotInAndAcknowledgedFalseOrderByIdDesc(Collection<String> excludedSources);
}
