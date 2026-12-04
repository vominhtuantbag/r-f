import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useCart } from '../cart/CartContext';
import {
  FoodCategoryGrid,
  FoodDishSection,
  FoodMenuHeader,
  FoodMerchantList,
  FoodPromoCarousel,
  FoodSearchBar,
} from './components';
import { useFoodMenuData } from './hooks/useFoodMenuData';
import type { FoodDishCard, FoodMerchantCard } from './types';
import { FOOD } from './theme';

export function FoodMenuScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const contentMax = Math.min(width, 560);
  const cart = useCart();
  const {
    data,
    filtered,
    loading,
    error,
    query,
    setQuery,
    categoryId,
    setCategoryId,
    merchantSort,
    setMerchantSort,
    toggleFavorite,
  } = useFoodMenuData();
  const [toast, setToast] = useState<string | null>(null);

  const styles = useMemo(() => createStyles(contentMax), [contentMax]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 1600);
  }, []);

  const onBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }, [router]);

  const onLocationPress = useCallback(() => {
    Alert.alert(
      'Địa chỉ giao hàng',
      `${data.locationCaption}: ${data.locationLabel}\n\nChọn địa chỉ giao hàng từ hồ sơ hoặc bản đồ (sắp có).`,
    );
  }, [data.locationCaption, data.locationLabel]);

  const openRestaurant = useCallback(
    (id: string) => {
      router.push({ pathname: '/food/restaurant/[id]', params: { id } });
    },
    [router],
  );

  const onAddDish = useCallback(
    (dish: FoodDishCard) => {
      if (dish.isClosed) return;
      cart.addLine({
        restaurantId: dish.restaurantId,
        restaurantName: dish.restaurantName,
        menuItemId: dish.menuItemId,
        name: dish.name,
        quantity: 1,
        unitPriceMinor: dish.priceMinor,
        addonNames: [],
      });
      showToast(`Đã thêm ${dish.name}`);
    },
    [cart, showToast],
  );

  const onPressDish = useCallback(
    (dish: FoodDishCard) => openRestaurant(dish.restaurantId),
    [openRestaurant],
  );

  const onPressMerchant = useCallback(
    (merchant: FoodMerchantCard) => openRestaurant(merchant.id),
    [openRestaurant],
  );

  const scrollToMerchants = useCallback(() => {
    showToast('Cuộn xuống danh sách quán gần bạn');
  }, [showToast]);

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.shell}>
        <FoodMenuHeader
          locationCaption={data.locationCaption}
          locationLabel={data.locationLabel}
          cartCount={cart.itemCount}
          notificationCount={data.notificationCount}
          onBack={onBack}
          onLocationPress={onLocationPress}
          onNotificationsPress={() => router.push('/(tabs)/notifications')}
          onCartPress={() => router.push('/(tabs)/cart')}
        />

        <FoodSearchBar
          value={query}
          placeholder={data.searchPlaceholder}
          onChangeText={setQuery}
          onClear={() => setQuery('')}
        />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {loading ? (
            <ActivityIndicator color={FOOD.orange} style={{ marginVertical: 12 }} />
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}

          <FoodPromoCarousel banners={data.banners} />

          <FoodCategoryGrid
            categories={data.categories}
            activeId={categoryId}
            onSelect={setCategoryId}
            onSeeMore={() => setCategoryId('all')}
          />

          <FoodDishSection
            title={data.suggestions.title}
            dishes={filtered.suggestions}
            onSeeAll={scrollToMerchants}
            onPressDish={onPressDish}
            onAddDish={onAddDish}
            onToggleFavorite={(d) => toggleFavorite(d.id)}
          />

          <FoodDishSection
            title={data.popular.title}
            dishes={filtered.popular}
            onSeeAll={scrollToMerchants}
            onPressDish={onPressDish}
            onAddDish={onAddDish}
            onToggleFavorite={(d) => toggleFavorite(d.id)}
          />

          <FoodDishSection
            title={data.deals.title}
            dishes={filtered.deals}
            onSeeAll={scrollToMerchants}
            onPressDish={onPressDish}
            onAddDish={onAddDish}
            onToggleFavorite={(d) => toggleFavorite(d.id)}
          />

          <FoodMerchantList
            merchants={filtered.merchants}
            sort={merchantSort}
            onChangeSort={setMerchantSort}
            onSeeAll={() => setMerchantSort('nearby')}
            onPressMerchant={onPressMerchant}
          />
        </ScrollView>

        {toast ? (
          <View style={styles.toast} pointerEvents="none">
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function createStyles(contentMax: number) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: FOOD.bg,
      alignItems: 'center',
    },
    shell: {
      flex: 1,
      width: '100%',
      maxWidth: contentMax,
      backgroundColor: FOOD.bg,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      paddingBottom: Platform.OS === 'web' ? 40 : 28,
    },
    error: {
      color: FOOD.discount,
      paddingHorizontal: 16,
      marginBottom: 8,
      fontSize: 13,
    },
    toast: {
      position: 'absolute',
      left: 24,
      right: 24,
      bottom: 28,
      backgroundColor: 'rgba(26,43,46,0.92)',
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      alignItems: 'center',
    },
    toastText: {
      color: '#FFFFFF',
      fontWeight: '600',
      fontSize: 13,
    },
  });
}
