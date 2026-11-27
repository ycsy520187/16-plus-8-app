import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Theme } from '@/src/theme';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: '404' }} />
      <View style={styles.container}>
        <Text style={styles.title}>页面未找到 / Page Not Found</Text>
        <Link href="/" style={styles.link}>
          <Text style={styles.linkText}>返回首页 / Back Home</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: Theme.bg,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: Theme.text,
  },
  link: {
    marginTop: 15,
    paddingVertical: 12,
  },
  linkText: {
    fontSize: 15,
    color: Theme.primary,
    fontWeight: '700',
  },
});
