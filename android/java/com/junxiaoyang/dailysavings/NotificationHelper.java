package com.junxiaoyang.dailysavings;

import android.content.Context;
import android.content.SharedPreferences;

import java.util.Calendar;

/**
 * 记录「今天是否已提醒过」，避免重复打扰；并保存用户自定义的提醒开关与时间。
 * 打开 App 时如果已经过了设定时间且当天还没提醒过（比如手机当时关机），补一条。
 */
final class NotificationHelper {

    private static final String PREFS = "daily_savings_prefs";
    private static final String KEY_LAST_DAY = "last_notif_day";
    private static final String KEY_ENABLED = "remind_enabled";
    private static final String KEY_HOUR = "remind_hour";
    private static final String KEY_MINUTE = "remind_minute";
    static final int DEFAULT_HOUR = 21;
    static final int DEFAULT_MINUTE = 0;

    private NotificationHelper() {
    }

    static String todayKey() {
        Calendar c = Calendar.getInstance();
        return c.get(Calendar.YEAR) + "-" + pad(c.get(Calendar.MONTH) + 1) + "-" + pad(c.get(Calendar.DAY_OF_MONTH));
    }

    private static String pad(int n) {
        return n < 10 ? "0" + n : String.valueOf(n);
    }

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static boolean isEnabled(Context ctx) {
        return prefs(ctx).getBoolean(KEY_ENABLED, true);
    }

    static int getHour(Context ctx) {
        return clamp(prefs(ctx).getInt(KEY_HOUR, DEFAULT_HOUR), 0, 23);
    }

    static int getMinute(Context ctx) {
        return clamp(prefs(ctx).getInt(KEY_MINUTE, DEFAULT_MINUTE), 0, 59);
    }

    static void saveReminder(Context ctx, boolean enabled, int hour, int minute) {
        prefs(ctx).edit()
                .putBoolean(KEY_ENABLED, enabled)
                .putInt(KEY_HOUR, clamp(hour, 0, 23))
                .putInt(KEY_MINUTE, clamp(minute, 0, 59))
                .apply();
    }

    static String reminderJson(Context ctx) {
        return "{\"enabled\":" + isEnabled(ctx)
                + ",\"hour\":" + getHour(ctx)
                + ",\"minute\":" + getMinute(ctx) + "}";
    }

    private static int clamp(int v, int lo, int hi) {
        return v < lo ? lo : (v > hi ? hi : v);
    }

    static boolean shownToday(Context ctx) {
        return todayKey().equals(prefs(ctx).getString(KEY_LAST_DAY, ""));
    }

    static void markShown(Context ctx) {
        prefs(ctx).edit().putString(KEY_LAST_DAY, todayKey()).apply();
    }

    static void showIfDueToday(Context ctx) {
        if (!isEnabled(ctx)) {
            return;
        }
        Calendar now = Calendar.getInstance();
        int minutes = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
        if (minutes >= getHour(ctx) * 60 + getMinute(ctx) && !shownToday(ctx)) {
            MainActivity.postReminder(ctx);
            markShown(ctx);
        }
    }
}
