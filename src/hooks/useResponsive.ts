import { useSyncExternalStore } from "react";
import { Platform, useWindowDimensions } from "react-native";

export interface ResponsiveInfo {
  width: number;
  height: number;
  isPhone: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  contentMaxWidth: number;
}

const emptySubscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export function useResponsive(): ResponsiveInfo {
  const windowDims = useWindowDimensions();
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  const width =
    Platform.OS === "web" && !hydrated
      ? 390
      : windowDims.width > 0
        ? windowDims.width
        : 390;
  const height =
    Platform.OS === "web" && !hydrated
      ? 844
      : windowDims.height > 0
        ? windowDims.height
        : 844;

  const isPhone = width < 768;
  const isTablet = width >= 768 && width < 1100;
  const isDesktop = width >= 1100;
  const contentMaxWidth = isPhone ? width : isTablet ? 680 : 720;

  return {
    width,
    height,
    isPhone,
    isTablet,
    isDesktop,
    contentMaxWidth,
  };
}
