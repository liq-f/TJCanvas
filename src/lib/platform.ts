import { Capacitor } from '@capacitor/core';

/** 是否运行在原生 App（Android/iOS）里 */
export const isNative = (): boolean => Capacitor.isNativePlatform();

export const platformName = (): string => Capacitor.getPlatform();
