package com.evolves.efit;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

public class StreakAppWidgetProvider extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        refresh(context);
    }

    public static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName component = new ComponentName(context, StreakAppWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(component);
        SharedPreferences prefs = context.getSharedPreferences("efit_streak_widget", Context.MODE_PRIVATE);
        String lastDate = prefs.getString("last_action_date", "");
        boolean countedToday = false;
        int currentStreak = prefs.getInt("current_streak", 0);
        if (!lastDate.isEmpty()) {
            try {
                SimpleDateFormat localDate = new SimpleDateFormat("yyyy-MM-dd", Locale.getDefault());
                String today = localDate.format(new Date());
                countedToday = lastDate.equals(today);
                SimpleDateFormat dayParser = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT);
                dayParser.setTimeZone(TimeZone.getTimeZone("UTC"));
                long daysSinceAction = (dayParser.parse(today).getTime() - dayParser.parse(lastDate).getTime()) / 86400000L;
                if (daysSinceAction > 1) currentStreak = 0;
            } catch (Exception ignored) { countedToday = prefs.getBoolean("today_counted", false); }
        }
        for (int id : ids) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_streak);
            views.setTextViewText(R.id.widget_streak_count, "🔥 " + currentStreak + " dias");
            views.setTextViewText(R.id.widget_streak_status, countedToday ? "Ação de hoje confirmada" : "Abra o e.fit e registre sua ação de hoje");
            Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
                views.setOnClickPendingIntent(R.id.widget_streak_root, PendingIntent.getActivity(context, 842, launch, flags));
            }
            manager.updateAppWidget(id, views);
        }
    }
}
