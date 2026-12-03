package com.nearmefriends.api;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class NearMeFriendsApiApplication {

	public static void main(String[] args) {
		SpringApplication.run(NearMeFriendsApiApplication.class, args);
	}

}
