package com.nearmefriends.api.post;

import com.nearmefriends.api.common.SocialEvents.ContentRemovedEvent;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("!dev-no-db")
public class PostModerationListener {

    private final PostRepository postRepository;

    public PostModerationListener(PostRepository postRepository) {
        this.postRepository = postRepository;
    }

    @EventListener
    @Transactional
    public void onContentRemoved(ContentRemovedEvent event) {
        if ("POST".equals(event.targetType())) {
            postRepository.findById(event.targetId()).ifPresent(post -> {
                post.setDeleted(true);
                postRepository.save(post);
            });
        }
    }
}
