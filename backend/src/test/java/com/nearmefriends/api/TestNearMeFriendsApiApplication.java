package com.nearmefriends.api;

import org.springframework.boot.SpringApplication;

public class TestNearMeFriendsApiApplication {

	public static void main(String[] args) {
		SpringApplication.from(NearMeFriendsApiApplication::main).with(TestcontainersConfiguration.class).run(args);
	}

}
