package com.linagora.calendar.e2e.docker;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Runs the test on the real clock rather than at the instant of {@link E2EClock}.
 *
 * <p>For a test that compares two instants taken by the browser across a reload: a reload goes
 * through the OIDC callback, which runs on the real clock (see {@link E2EClock#install}), so
 * its dates and the ones of the page around it differ by the shift of the test, days apart.
 */
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.METHOD)
public @interface RealClock {
}
