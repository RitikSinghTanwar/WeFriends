package com.nearmefriends.api.chat;

import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "chat_poll_votes")
public class ChatPollVote {

    @EmbeddedId
    private ChatPollVoteId id;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        this.createdAt = Instant.now();
    }

    public ChatPollVoteId getId() {
        return id;
    }

    public void setId(ChatPollVoteId id) {
        this.id = id;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
