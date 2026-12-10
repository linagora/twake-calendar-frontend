package com.linagora.calendar.e2e.docker;

import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import com.microsoft.playwright.APIResponse;
import com.microsoft.playwright.Page;
import com.microsoft.playwright.Route;

/**
 * Overrides one boolean of the domain settings the side service answers the SPA, for one test.
 *
 * <p>The settings belong to the domain every test signs in to: setting them through the webadmin
 * API would leak into the tests running alongside. The browser is told instead to patch the
 * answer of {@code GET /api/domain/settings}, its headers -- CORS included -- kept.
 *
 * <p>Set the override <b>before logging in</b>, the settings are read once, with the user.
 */
public final class DomainSettingsOverride {
    // They describe the original body: "false" is one byte longer than "true", a stale length
    // would truncate the JSON, and the SPA would fall back to the defaults. Playwright computes
    // the length of the new body when none is given.
    private static final Set<String> BODY_HEADERS = Set.of("content-length", "content-encoding", "transfer-encoding");

    private DomainSettingsOverride() {
    }

    public static void set(Page page, String name, boolean value) {
        Pattern field = Pattern.compile("\"" + Pattern.quote(name) + "\"\\s*:\\s*(true|false)");
        page.context().route("**/api/domain/settings", route -> {
            if (!"GET".equals(route.request().method())) {
                route.resume();
                return;
            }
            APIResponse response = fetchFromTheHost(route);
            route.fulfill(new Route.FulfillOptions()
                .setStatus(response.status())
                .setHeaders(headersWithoutBodyDescription(response))
                .setBody(field.matcher(response.text())
                    .replaceAll(Matcher.quoteReplacement("\"" + name + "\":" + value))));
        });
    }

    // route.fetch() leaves from the Playwright driver, not from the browser: the host resolver
    // rules of Chromium do not apply there and "api" does not resolve. Aim at the port docker
    // published, and keep the host name the proxy routes on.
    private static APIResponse fetchFromTheHost(Route route) {
        Map<String, String> headers = new HashMap<>(route.request().headers());
        headers.put("host", "api");
        return route.fetch(new Route.FetchOptions()
            .setUrl(TwakeCalendarStack.singleton().url(TwakeCalendarStack.Service.PROXY, "http") + "/api/domain/settings")
            .setHeaders(headers));
    }

    // Playwright lower cases the names of the headers it returns
    private static Map<String, String> headersWithoutBodyDescription(APIResponse response) {
        return response.headers().entrySet().stream()
            .filter(header -> !BODY_HEADERS.contains(header.getKey()))
            .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
    }
}
