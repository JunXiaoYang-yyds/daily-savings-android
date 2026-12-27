package com.junxiaoyang.dailysavings;

import android.content.Context;
import android.content.SharedPreferences;

import java.util.Calendar;

/**
 * 记录「今天是否已提醒过」，避免重复打扰。
 * 打开 App 时如果已经过了 21:00 且当天还没提醒过（比如手机当时关机），补一条。
 */
final class NotificationHelper {

    private static final String PREFS = "daily_savings_prefs";
    private static final String KEY_LAST_DAY = "last_notif_day";
    static final int REMIND_HOUR = 21;
    static final int REMIND_MINUTE = 0;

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

    static boolean shownToday(Context ctx) {
        return todayKey().equals(prefs(ctx).getString(KEY_LAST_DAY, ""));
    }

    static void markShown(Context ctx) {
        prefs(ctx).edit().putString(KEY_LAST_DAY, todayKey()).apply();
    }

    static void showIfDueToday(Context ctx) {
        Calendar now = Calendar.getInstance();
        int minutes = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
        if (minutes >= REMIND_HOUR * 60 + REMIND_MINUTE && !shownToday(ctx)) {
            MainActivity.postReminder(ctx);
            markShown(ctx);
        }
    }
}
