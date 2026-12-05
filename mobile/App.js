// Ilm phone app: a native shell around the Ilm web app.
// Native parts: app icon + splash, daily reminder, read-aloud voice, opening outside links in the browser, offline screen.
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { WebView } from "react-native-webview";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as Speech from "expo-speech";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";

const ILM_URL = (Constants.expoConfig?.extra?.ilmUrl || "").replace(/\/$/, "");
const TEAL = "#0f5257";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

// One gentle reminder a day at 7 PM, so the streak keeps going.
async function scheduleDailyReminder() {
  try {
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== "granted") return;
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("daily", { name: "Daily lesson", importance: Notifications.AndroidImportance.DEFAULT });
    }
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    if (existing.some(n => n.identifier === "ilm-daily")) return;
    await Notifications.scheduleNotificationAsync({
      identifier: "ilm-daily",
      content: { title: "Your 3-minute lesson is ready", body: "Keep your Ilm streak alive. Today: a new field to explore." },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 19, minute: 0, channelId: "daily" },
    });
  } catch {}
}

function isOwnPage(url) {
  return url.startsWith(ILM_URL) || url.startsWith("about:") || url.startsWith("data:") || url.startsWith("blob:");
}

export default function App() {
  const web = useRef(null);
  const [failed, setFailed] = useState(false);
  const [key, setKey] = useState(0);

  useEffect(() => { scheduleDailyReminder(); }, []);

  // Android back button: go back inside the app first.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (web.current) { web.current.goBack(); return true; }
      return false;
    });
    return () => sub.remove();
  }, []);

  function onMessage(e) {
    let m; try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (m.type === "speak") {
      Speech.stop();
      Speech.speak(String(m.text || ""), { language: m.lang === "ar" ? "ar-SA" : "en-US", rate: 0.98 });
    } else if (m.type === "stop") {
      Speech.stop();
    }
  }

  const notConfigured = !ILM_URL || ILM_URL.includes("YOUR-ILM-SERVER");

  return (
    <SafeAreaProvider>
      <StatusBar style="light" backgroundColor={TEAL} />
      <SafeAreaView style={styles.root} edges={["top"]}>
        {notConfigured ? (
          <Message title="Almost there" body={"Set the Ilm server address in app.json (extra.ilmUrl), then reopen the app."} />
        ) : failed ? (
          <Message title="No connection" body="Ilm needs the internet for new lessons." action="Try again" onAction={() => { setFailed(false); setKey(k => k + 1); }} />
        ) : (
          <WebView
            key={key}
            ref={web}
            source={{ uri: ILM_URL }}
            style={styles.root}
            originWhitelist={["*"]}
            javaScriptEnabled
            domStorageEnabled
            allowsBackForwardNavigationGestures
            setSupportMultipleWindows={false}
            startInLoadingState
            renderLoading={() => <View style={styles.center}><ActivityIndicator color="#fff" size="large" /></View>}
            onMessage={onMessage}
            onError={() => setFailed(true)}
            onHttpError={e => { if (e.nativeEvent.statusCode >= 500) setFailed(true); }}
            onShouldStartLoadWithRequest={req => {
              if (isOwnPage(req.url)) return true;
              Linking.openURL(req.url).catch(() => {});
              return false;
            }}
          />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function Message({ title, body, action, onAction }) {
  return (
    <View style={styles.center}>
      <Text style={styles.logo}>Ilm</Text>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>
      {action ? <Pressable style={styles.btn} onPress={onAction}><Text style={styles.btnText}>{action}</Text></Pressable> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: TEAL },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, backgroundColor: TEAL },
  logo: { color: "#fff", fontSize: 48, fontWeight: "700", marginBottom: 16 },
  title: { color: "#fff", fontSize: 22, fontWeight: "600", marginBottom: 8 },
  body: { color: "#d9e8e6", fontSize: 16, textAlign: "center", lineHeight: 22 },
  btn: { marginTop: 24, backgroundColor: "#ff6b4a", paddingHorizontal: 28, paddingVertical: 14, borderRadius: 999 },
  btnText: { color: "#fff", fontWeight: "600", fontSize: 16 },
});
