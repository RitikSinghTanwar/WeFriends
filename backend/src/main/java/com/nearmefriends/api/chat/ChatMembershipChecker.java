package com.nearmefriends.api.chat;

import com.nearmefriends.api.security.ConversationMembershipChecker;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("!dev-no-db")
public class ChatMembershipChecker implements ConversationMembershipChecker {

    private final ConversationMemberRepository memberRepository;

    public ChatMembershipChecker(ConversationMemberRepository memberRepository) {
        this.memberRepository = memberRepository;
    }

    @Override
    public boolean isMember(UUID userId, UUID conversationId) {
        if (userId == null || conversationId == null) {
            return false;
        }
        return memberRepository.existsByIdConversationIdAndIdUserId(conversationId, userId);
    }
}
