import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

enum ErpSidebarStyle { darkExecutive, brandTinted, lightClean, midnightBlack }

class UiCustomizationState {
  final Color primaryColor;
  final Color? lightCanvasColor;
  final Color? darkCanvasColor;
  final ErpSidebarStyle sidebarStyle;
  final double fontScale;
  final double cardRadius;
  final double densityScale;
  final bool enableShadows;
  final bool enableAnimations;
  final bool showAmbientGlow;

  const UiCustomizationState({
    this.primaryColor = const Color(0xFF0D9488),
    this.lightCanvasColor,
    this.darkCanvasColor,
    this.sidebarStyle = ErpSidebarStyle.darkExecutive,
    this.fontScale = 1.0,
    this.cardRadius = 14.0,
    this.densityScale = 1.0,
    this.enableShadows = true,
    this.enableAnimations = true,
    this.showAmbientGlow = true,
  });

  Color get primaryDark => HSLColor.fromColor(primaryColor)
      .withLightness(
          (HSLColor.fromColor(primaryColor).lightness - 0.10).clamp(0.12, 0.85))
      .toColor();

  Color get primaryLight => HSLColor.fromColor(primaryColor)
      .withLightness(
          (HSLColor.fromColor(primaryColor).lightness + 0.18).clamp(0.25, 0.85))
      .toColor();

  Color get effectiveLightCanvas => lightCanvasColor ?? const Color(0xFFF1F5F9);
  Color get effectiveDarkCanvas => darkCanvasColor ?? const Color(0xFF070D19);

  UiCustomizationState copyWith({
    Color? primaryColor,
    ErpSidebarStyle? sidebarStyle,
    double? fontScale,
    double? cardRadius,
    bool? enableShadows,
  }) =>
      UiCustomizationState(
        primaryColor: primaryColor ?? this.primaryColor,
        lightCanvasColor: lightCanvasColor,
        darkCanvasColor: darkCanvasColor,
        sidebarStyle: sidebarStyle ?? this.sidebarStyle,
        fontScale: fontScale ?? this.fontScale,
        cardRadius: cardRadius ?? this.cardRadius,
        densityScale: densityScale,
        enableShadows: enableShadows ?? this.enableShadows,
        enableAnimations: enableAnimations,
        showAmbientGlow: showAmbientGlow,
      );
}

class UiCustomizationNotifier extends Notifier<UiCustomizationState> {
  @override
  UiCustomizationState build() => const UiCustomizationState();

  void setPrimaryColor(Color color) =>
      state = state.copyWith(primaryColor: color);
  void setSidebarStyle(ErpSidebarStyle style) =>
      state = state.copyWith(sidebarStyle: style);
}

final themeModeProvider = StateProvider<ThemeMode>((ref) => ThemeMode.light);
final localeProvider = StateProvider<Locale>((ref) => const Locale('ar'));
final uiCustomizationProvider =
    NotifierProvider<UiCustomizationNotifier, UiCustomizationState>(
  UiCustomizationNotifier.new,
);
