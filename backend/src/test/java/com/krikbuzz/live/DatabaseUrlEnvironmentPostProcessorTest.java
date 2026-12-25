package com.krikbuzz.live;

import com.krikbuzz.live.config.DatabaseUrlEnvironmentPostProcessor;
import org.junit.jupiter.api.Test;
import org.springframework.boot.SpringApplication;
import org.springframework.mock.env.MockEnvironment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class DatabaseUrlEnvironmentPostProcessorTest {

    private final DatabaseUrlEnvironmentPostProcessor processor = new DatabaseUrlEnvironmentPostProcessor();

    @Test
    void handlesUnencodedSpecialCharsInSupabasePassword() {
        MockEnvironment env = new MockEnvironment()
                .withProperty("DATABASE_URL", "\"postgresql://postgres.abc:p@ss#wo?rd!@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres\"");

        processor.postProcessEnvironment(env, new SpringApplication());

        assertEquals(
                "jdbc:postgresql://aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require",
                env.getProperty("spring.datasource.url")
        );
        assertEquals("postgres.abc", env.getProperty("spring.datasource.username"));
        assertEquals("p@ss#wo?rd!", env.getProperty("spring.datasource.password"));
    }

    @Test
    void addsPrepareThresholdForPort6543() {
        MockEnvironment env = new MockEnvironment()
                .withProperty("DATABASE_URL", "postgres://postgres.xyz:p%40ss@aws-0-us-east-1.pooler.supabase.com:6543/postgres");

        processor.postProcessEnvironment(env, new SpringApplication());

        assertEquals("jdbc:postgresql://aws-0-us-east-1.pooler.supabase.com:6543/postgres?sslmode=require&prepareThreshold=0",
                env.getProperty("spring.datasource.url")
        );
        assertEquals("p@ss", env.getProperty("spring.datasource.password"));
    }

    @Test
    void preservesLiteralPlusInUnencodedPassword() {
        MockEnvironment env = new MockEnvironment()
                .withProperty("DATABASE_URL", "postgresql://postgres.abc:a+b+c@aws-0-eu-central-1.pooler.supabase.com:5432/postgres");

        processor.postProcessEnvironment(env, new SpringApplication());

        assertEquals("a+b+c", env.getProperty("spring.datasource.password"));
    }

    @Test
    void handlesSpringDatasourceUrlAndLeavesJdbcUntouched() {
        MockEnvironment rawSpringEnv = new MockEnvironment()
                .withProperty("SPRING_DATASOURCE_URL", "postgresql://u:p@db.example.com:5432/postgres");
        processor.postProcessEnvironment(rawSpringEnv, new SpringApplication());
        assertEquals("jdbc:postgresql://db.example.com:5432/postgres?sslmode=require", rawSpringEnv.getProperty("spring.datasource.url"));

        MockEnvironment jdbcEnv = new MockEnvironment()
                .withProperty("DATABASE_URL", "jdbc:postgresql://db.example.com:5432/postgres?sslmode=require");
        processor.postProcessEnvironment(jdbcEnv, new SpringApplication());
        assertNull(jdbcEnv.getProperty("spring.datasource.url"));
    }
}
