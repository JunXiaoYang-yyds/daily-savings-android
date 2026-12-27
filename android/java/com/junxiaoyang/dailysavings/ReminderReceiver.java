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
        c.set(Calendar.HOUR_OF_DAY, NotificationHelper.getHour(context));
        c.set(Calendar.MINUTE, NotificationHelper.getMinute(context));
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        if (c.getTimeInMillis() <= System.currentTimeMillis()) {
            c.add(Calendar.DAY_OF_YEAR, 1);
        }
        return c.getTimeInMillis();
    }
}
