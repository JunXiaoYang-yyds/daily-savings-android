package com.junxiaoyang.dailysavings;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import java.util.Calendar;

/**
 * 每天 21:00 发一条存钱提醒；触发后再排下一天的一次。
 * 用 setAndAllowWhileIdle（非精确闹钟），不需要 SCHEDULE_EXACT_ALARM 权限，省电模式下也能响。
 */
public class ReminderReceiver extends BroadcastReceiver {

    private static final int REQ_CODE = 2001;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!"com.junxiaoyang.dailysavings.REMIND".equals(intent.getAction())) {
            return;
        }
        MainActivity.postReminder(context);
        NotificationHelper.markShown(context);
        scheduleNext(context);
    }

    /** 安排下一次提醒（若今天已过 21:00 则排到明天）。 */
    static void schedule(Context context) {
        scheduleNext(context);
    }

    private static void scheduleNext(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            return;
        }
        long triggerAt = nextTriggerMillis();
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

    private static long nextTriggerMillis() {
        Calendar c = Calendar.getInstance();
        c.set(Calendar.HOUR_OF_DAY, NotificationHelper.REMIND_HOUR);
        c.set(Calendar.MINUTE, NotificationHelper.REMIND_MINUTE);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        if (c.getTimeInMillis() <= System.currentTimeMillis()) {
            c.add(Calendar.DAY_OF_YEAR, 1);
        }
        return c.getTimeInMillis();
    }
}
