package com.junxiaoyang.dailysavings;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** 手机重启或 App 更新后，把每天 21:00 的闹钟重新排上。 */
public class BootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent == null ? "" : String.valueOf(intent.getAction());
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            ReminderReceiver.schedule(context);
            NotificationHelper.showIfDueToday(context);
        }
    }
}
