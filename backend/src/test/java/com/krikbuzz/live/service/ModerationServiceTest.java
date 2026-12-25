package com.krikbuzz.live.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ModerationServiceTest {

    @Test
    void blocksPunctuationSeparatedProfanityWithoutFlaggingNormalBanter() {
        ModerationService svc = new ModerationService(new ObjectMapper(), "groq", "", "", "", 500);
        assertFalse(svc.check("what a f.u.c.k.i.n.g drop").allowed());
        assertFalse(svc.check("total a s s h o l e").allowed());
        assertTrue(svc.check("What a shot by Kohli!").allowed());
        assertTrue(svc.check("That is a win for India").allowed());
    }
}
