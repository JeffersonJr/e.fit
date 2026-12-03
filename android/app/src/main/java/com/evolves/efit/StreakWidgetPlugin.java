package com.evolves.efit;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.appwidget.AppWidgetManager;
import android.widget.RemoteViews;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "StreakWidget")
public class StreakWidgetPlugin extends Plugin {
    @PluginMethod
    public void sync(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences("efit_streak_widget", Context.MODE_PRIVATE);
        prefs.edit()
            .putInt("current_streak", Math.max(0, call.getInt("currentStreak", 0)))
            .putInt("best_streak", Math.max(0, call.getInt("bestStreak", 0)))
            .putString("last_action_date", call.getString("lastActionDate", ""))
            .putBoolean("today_counted", call.getBoolean("todayCounted", false))
            .apply();
        StreakAppWidgetProvider.refresh(context);
        JSObject result = new JSObject();
        result.put("synced", true);
        call.resolve(result);
    }
}
