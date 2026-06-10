package com.demo.vworld;

import java.util.HashMap;
import java.util.Map;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.ConfigurableApplicationContext;

@SpringBootApplication
public class VworldApplication {

	public static void main(String[] args) {
		SpringApplication application = new SpringApplication(VworldApplication.class);
		// application.properties가 클래스패스에 안 올라오는 경우(Eclipse .classpath의 excluding="**" 등)에도 포트 고정
		Map<String, Object> defaults = new HashMap<>();
		defaults.put("server.port", "8100");
		application.setDefaultProperties(defaults);
		ConfigurableApplicationContext ctx = application.run(args);
		System.out.println(">>> Resolved server.port = " + ctx.getEnvironment().getProperty("server.port"));
	}

}
