import { Tabs } from "expo-router";
import { Drawer } from "../../components/drawer";
import { PillNav } from "../../components/pillnav";

export default function TabsLayout() {
  return (
    <>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            backgroundColor: "transparent",
            borderTopWidth: 0,
            elevation: 0,
            position: "absolute",
            bottom: 20,
            left: 20,
            right: 20,
            height: 70,
          },
        }}
        tabBar={(p) => <PillNav {...p} />}
      >
        <Tabs.Screen name="home" options={{ title: "Home" }} />
        <Tabs.Screen name="downloads" options={{ title: "Downloads" }} />
      </Tabs>
      <Drawer />
    </>
  );
}
