package com.nadeulirang;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

// 테스트는 DB가 꺼져 있어도 돌아야 한다. 그래서 켜질 때 DB에 접속하는 마이그레이션(Flyway)은 끈다.
@SpringBootTest(properties = "spring.flyway.enabled=false")
class ServerApplicationTests {

	@Test
	void contextLoads() {
	}

}
