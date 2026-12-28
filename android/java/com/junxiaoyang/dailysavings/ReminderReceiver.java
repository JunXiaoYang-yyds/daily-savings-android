package com.junxiaoyang.dailysavings;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import java.util.Calendar;

/**
 * 按用户设定的时间每天发一条存钱提醒；触发后再排下一天的一次。
 * 用 setAndAllowWhileIdle（非精确闹钟），不需要 SCHEDULE_EXACT_ALARM 权限，省电模式下也能响。
 */
public class ReminderReceiver extends BroadcastReceiver {

    private static final int REQ_CODE = 2001;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!"com.junxiaoyang.dailysavings.REMIND".equals(intent.getAction())) {
            return;
        }
        if (!NotificationHelper.isEnabled(context)) {
            return;
        }
        MainActivity.postReminder(context);
        NotificationHelper.markShown(context);
        scheduleNext(context);
    }

    /** 按当前设置安排下一次提醒；关闭时取消闹钟。 */
    static void schedule(Context context) {
        if (!NotificationHelper.isEnabled(context)) {
            cancel(context);
            return;
        }
        scheduleNext(context);
    }

    private static void cancel(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            am.cancel(pendingIntent(context));
        }
    }

    private static void scheduleNext(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null || !NotificationHelper.isEnabled(context)) {
            return;
        }
        long triggerAt = nextTriggerMillis(context);
        PendingIntent pi = pendingIntent(context);
        if (Build.VERSION.SDK_INT >= 23) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
        } else {
            am.set(AlarmManager.RTC_WAKEUP, triggerAt, pi);
        }
    }

    private static PendingIntent pendingIntent(Context context) {
        Intent i = new Intent(context, ReminderReceiver.class);
        i.setAction("com.junxiaoyang.dailysavings.REMIND");
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(context, REQ_CODE, i, flags);
    }

    private static long nextTriggerMillis(Context context) {
        Calendar c = Calendar.getInstance();
        int hour = NotificationHelper.getHour(context);
        int minute = NotificationHelper.getMinute(context);
        String mode = NotificationHelper.getMode(context);
        long now = System.currentTimeMillis();
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        if ("week".equals(mode)) {
            // 每周提醒：下一次的指定星期（0=周日 对应 Calendar 1）
            int targetDow = NotificationHelper.getWeekday(context) + 1;
            c.set(Calendar.HOUR_OF_DAY, hour);
            c.set(Calendar.MINUTE, minute);
            int diff = (targetDow - c.get(Calendar.DAY_OF_WEEK) + 7) % 7;
            c.add(Calendar.DAY_OF_YEAR, diff);
            if (c.getTimeInMillis() <= now) {
                c.add(Calendar.DAY_OF_YEAR, 7);
            }
            return c.getTimeInMillis();
        }
        if ("month".equals(mode)) {
            // 每月提醒：本月指定日（超过当月天数按月末），已过则排到下月
            int day = NotificationHelper.getMonthday(context);
            int max = c.getActualMaximum(Calendar.DAY_OF_MONTH);
            if (day > max) { day = max; }
            c.set(Calendar.DAY_OF_MONTH, day);
            c.set(Calendar.HOUR_OF_DAY, hour);
            c.set(Calendar.MINUTE, minute);
            if (c.getTimeInMillis() <= now) {
                c.add(Calendar.MONTH, 1);
                int max2 = c.getActualMaximum(Calendar.DAY_OF_MONTH);
                int day2 = NotificationHelper.getMonthday(context);
                if (day2 > max2) { day2 = max2; }
                c.set(Calendar.DAY_OF_MONTH, day2);
            }
            return c.getTimeInMillis();
        }
        // 每日提醒
        c.set(Calendar.HOUR_OF_DAY, hour);
        c.set(Calendar.MINUTE, minute);
        if (c.getTimeInMillis() <= now) {
            c.add(Calendar.DAY_OF_YEAR, 1);
        }
        return c.getTimeInMillis();
    }
}
