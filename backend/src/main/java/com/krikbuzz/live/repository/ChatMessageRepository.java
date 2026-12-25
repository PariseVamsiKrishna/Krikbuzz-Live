package com.krikbuzz.live.repository;

import com.krikbuzz.live.entity.ChatMessage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, Long> {
    List<ChatMessage> findTop50ByMatchIdOrderByCreatedAtDescIdDesc(String matchId);
}
