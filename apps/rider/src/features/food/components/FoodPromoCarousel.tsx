import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { FoodPromoBanner } from '../types';
import { FOOD } from '../theme';

export interface FoodPromoCarouselProps {
  banners: FoodPromoBanner[];
  onPress?: (banner: FoodPromoBanner) => void;
  autoSlideMs?: number;
}

export function FoodPromoCarousel({
  banners,
  onPress,
  autoSlideMs = 4200,
}: FoodPromoCarouselProps) {
  const { width: windowWidth } = useWindowDimensions();
  const contentWidth = Math.min(windowWidth, 560);
  const sidePad = 16;
  const gap = 12;
  const cardWidth = contentWidth - sidePad * 2;
  const [index, setIndex] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const userScrolling = useRef(false);

  useEffect(() => {
    if (banners.length <= 1 || autoSlideMs <= 0) return;
    const timer = setInterval(() => {
      if (userScrolling.current) return;
      setIndex((prev) => {
        const next = (prev + 1) % banners.length;
        scrollRef.current?.scrollTo({
          x: next * (cardWidth + gap),
          animated: true,
        });
        return next;
      });
    }, autoSlideMs);
    return () => clearInterval(timer);
  }, [autoSlideMs, banners.length, cardWidth]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    const next = Math.round(x / (cardWidth + gap));
    if (next !== index && next >= 0 && next < banners.length) setIndex(next);
  };

  if (!banners.length) return null;

  return (
    <View style={styles.wrap}>
      <ScrollView
        ref={scrollRef}
        horizontal
        decelerationRate="fast"
        snapToInterval={cardWidth + gap}
        snapToAlignment="start"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: sidePad, gap }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onScrollBeginDrag={() => {
          userScrolling.current = true;
        }}
        onMomentumScrollEnd={() => {
          userScrolling.current = false;
        }}
      >
        {banners.map((banner) => (
          <Pressable
            key={banner.id}
            style={[styles.card, { width: cardWidth }]}
            onPress={() => onPress?.(banner)}
            accessibilityRole="button"
            accessibilityLabel={banner.title}
          >
            {banner.imageUrl ? (
              <Image source={{ uri: banner.imageUrl }} style={styles.image} />
            ) : (
              <LinearGradient
                colors={['#FFE0C2', banner.accent]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.image}
              />
            )}
            <LinearGradient
              colors={['rgba(0,0,0,0.55)', 'transparent']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.overlay}
            >
              <Text style={styles.title} numberOfLines={2}>
                {banner.title}
              </Text>
              <Text style={styles.subtitle} numberOfLines={2}>
                {banner.subtitle}
              </Text>
            </LinearGradient>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.dots}>
        {banners.map((b, i) => (
          <View key={b.id} style={[styles.dot, i === index && styles.dotActive]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 8,
  },
  card: {
    height: 140,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: FOOD.chipBg,
  },
  image: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 14,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    lineHeight: 20,
  },
  subtitle: {
    marginTop: 4,
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12,
    fontWeight: '500',
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#D5DBE0',
  },
  dotActive: {
    backgroundColor: FOOD.orange,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
