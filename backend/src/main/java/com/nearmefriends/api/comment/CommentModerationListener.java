package com.nearmefriends.api.comment;

import com.nearmefriends.api.common.SocialEvents.ContentRemovedEvent;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("!dev-no-db")
public class CommentModerationListener {

    private final CommentRepository commentRepository;

    public CommentModerationListener(CommentRepository commentRepository) {
        this.commentRepository = commentRepository;
    }

    @EventListener
    @Transactional
    public void onContentRemoved(ContentRemovedEvent event) {
        if ("COMMENT".equals(event.targetType())) {
            commentRepository.findById(event.targetId()).ifPresent(comment -> {
                comment.setDeleted(true);
                commentRepository.save(comment);
            });
        }
    }
}
