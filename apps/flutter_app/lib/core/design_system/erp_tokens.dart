import 'package:flutter/material.dart';
import '../theme/theme_provider.dart';

class ErpThemeRuntime extends ThemeExtension<ErpThemeRuntime> {
  final Color primaryColor;
  final Color primaryDark;
  final Color primaryLight;
  final Color lightCanvas;
  final Color darkCanvas;
  final ErpSidebarStyle sidebarStyle;
  final double cardRadius;
  final double densityScale;
  final bool enableShadows;
  final bool enableAnimations;
  final bool showAmbientGlow;

  const ErpThemeRuntime({
    this.primaryColor = const Color(0xFF0D9488),
    this.primaryDark = const Color(0xFF0F766E),
    this.primaryLight = const Color(0xFF2DD4BF),
    this.lightCanvas = const Color(0xFFF1F5F9),
    this.darkCanvas = const Color(0xFF070D19),
    this.sidebarStyle = ErpSidebarStyle.darkExecutive,
    this.cardRadius = 14.0,
    this.densityScale = 1.0,
    this.enableShadows = true,
    this.enableAnimations = true,
    this.showAmbientGlow = true,
  });

  factory ErpThemeRuntime.fromConfig(UiCustomizationState c) => ErpThemeRuntime(
        primaryColor: c.primaryColor,
        primaryDark: c.primaryDark,
        primaryLight: c.primaryLight,
        lightCanvas: c.effectiveLightCanvas,
        darkCanvas: c.effectiveDarkCanvas,
        sidebarStyle: c.sidebarStyle,
        cardRadius: c.cardRadius,
        densityScale: c.densityScale,
        enableShadows: c.enableShadows,
        enableAnimations: c.enableAnimations,
        showAmbientGlow: c.showAmbientGlow,
      );

  static ErpThemeRuntime of(BuildContext context) =>
      Theme.of(context).extension<ErpThemeRuntime>() ?? const ErpThemeRuntime();

  @override
  ErpThemeRuntime copyWith({
    Color? primaryColor,
    Color? primaryDark,
    Color? primaryLight,
    Color? lightCanvas,
    Color? darkCanvas,
    ErpSidebarStyle? sidebarStyle,
    double? cardRadius,
    double? densityScale,
    bool? enableShadows,
    bool? enableAnimations,
    bool? showAmbientGlow,
  }) =>
      ErpThemeRuntime(
        primaryColor: primaryColor ?? this.primaryColor,
        primaryDark: primaryDark ?? this.primaryDark,
        primaryLight: primaryLight ?? this.primaryLight,
        lightCanvas: lightCanvas ?? this.lightCanvas,
        darkCanvas: darkCanvas ?? this.darkCanvas,
        sidebarStyle: sidebarStyle ?? this.sidebarStyle,
        cardRadius: cardRadius ?? this.cardRadius,
        densityScale: densityScale ?? this.densityScale,
        enableShadows: enableShadows ?? this.enableShadows,
        enableAnimations: enableAnimations ?? this.enableAnimations,
        showAmbientGlow: showAmbientGlow ?? this.showAmbientGlow,
      );

  @override
  ErpThemeRuntime lerp(
      covariant ThemeExtension<ErpThemeRuntime>? other, double t) {
    if (other is! ErpThemeRuntime) return this;
    return ErpThemeRuntime(
      primaryColor:
          Color.lerp(primaryColor, other.primaryColor, t) ?? primaryColor,
      primaryDark: Color.lerp(primaryDark, other.primaryDark, t) ?? primaryDark,
      primaryLight:
          Color.lerp(primaryLight, other.primaryLight, t) ?? primaryLight,
      lightCanvas: Color.lerp(lightCanvas, other.lightCanvas, t) ?? lightCanvas,
      darkCanvas: Color.lerp(darkCanvas, other.darkCanvas, t) ?? darkCanvas,
      sidebarStyle: t < 0.5 ? sidebarStyle : other.sidebarStyle,
      cardRadius: cardRadius + (other.cardRadius - cardRadius) * t,
      densityScale: densityScale + (other.densityScale - densityScale) * t,
      enableShadows: t < 0.5 ? enableShadows : other.enableShadows,
      enableAnimations: t < 0.5 ? enableAnimations : other.enableAnimations,
      showAmbientGlow: t < 0.5 ? showAmbientGlow : other.showAmbientGlow,
    );
  }
}

class ErpColors {
  ErpColors._();

  static const Color primary = Color(0xFF0D9488);
  static const Color primaryDark = Color(0xFF0F766E);
  static const Color primaryLight = Color(0xFF2DD4BF);

  static const Color sidebarBgTop = Color(0xFF0B1623);
  static const Color sidebarBgBottom = Color(0xFF0F2132);
  static const Color sidebarBorder = Color(0xFF1C3042);
  static const Color sidebarText = Color(0xFFCBD5E1);
  static const Color sidebarTextMuted = Color(0xFF7B93AB);

  static const Color canvasLight = Color(0xFFF1F5F9);
  static const Color surfaceLight = Color(0xFFFFFFFF);
  static const Color surfaceSubtleLight = Color(0xFFF8FAFC);
  static const Color borderLight = Color(0xFFE2E8F0);
  static const Color textPrimaryLight = Color(0xFF0F172A);
  static const Color textSecondaryLight = Color(0xFF475569);
  static const Color textMutedLight = Color(0xFF64748B);

  static const Color canvasDark = Color(0xFF070D19);
  static const Color surfaceDark = Color(0xFF0F172A);
  static const Color surfaceSubtleDark = Color(0xFF162235);
  static const Color borderDark = Color(0xFF1E293B);
  static const Color textPrimaryDark = Color(0xFFF8FAFC);
  static const Color textSecondaryDark = Color(0xFFCBD5E1);
  static const Color textMutedDark = Color(0xFF94A3B8);

  static const Color success = Color(0xFF10B981);
  static const Color successSoftLight = Color(0xFFD1FAE5);
  static const Color successSoftDark = Color(0xFF064E3B);
  static const Color warning = Color(0xFFF59E0B);
  static const Color warningSoftLight = Color(0xFFFEF3C7);
  static const Color warningSoftDark = Color(0xFF78350F);
  static const Color danger = Color(0xFFEF4444);
  static const Color dangerSoftLight = Color(0xFFFEE2E2);
  static const Color dangerSoftDark = Color(0xFF7F1D1D);
  static const Color info = Color(0xFF0EA5E9);
  static const Color infoSoftLight = Color(0xFFE0F2FE);
  static const Color infoSoftDark = Color(0xFF0C4A6E);
  static const Color violet = Color(0xFF8B5CF6);
  static const Color indigo = Color(0xFF6366F1);

  static const List<Color> chartPalette = [
    Color(0xFF0D9488),
    Color(0xFF0EA5E9),
    Color(0xFF8B5CF6),
    Color(0xFFF59E0B),
    Color(0xFF10B981),
    Color(0xFFF43F5E),
  ];

  static Color primaryOf(BuildContext context) =>
      ErpThemeRuntime.of(context).primaryColor;
  static Color primaryDarkOf(BuildContext context) =>
      ErpThemeRuntime.of(context).primaryDark;
  static Color primaryLightOf(BuildContext context) =>
      ErpThemeRuntime.of(context).primaryLight;

  static Color canvas(BuildContext context) {
    final rt = ErpThemeRuntime.of(context);
    return Theme.of(context).brightness == Brightness.dark
        ? rt.darkCanvas
        : rt.lightCanvas;
  }

  static Color surface(BuildContext context) =>
      Theme.of(context).brightness == Brightness.dark
          ? surfaceDark
          : surfaceLight;
  static Color surfaceSubtle(BuildContext context) =>
      Theme.of(context).brightness == Brightness.dark
          ? surfaceSubtleDark
          : surfaceSubtleLight;
  static Color border(BuildContext context) =>
      Theme.of(context).brightness == Brightness.dark
          ? borderDark
          : borderLight;
  static Color textPrimary(BuildContext context) =>
      Theme.of(context).brightness == Brightness.dark
          ? textPrimaryDark
          : textPrimaryLight;
  static Color textSecondary(BuildContext context) =>
      Theme.of(context).brightness == Brightness.dark
          ? textSecondaryDark
          : textSecondaryLight;
  static Color textMuted(BuildContext context) =>
      Theme.of(context).brightness == Brightness.dark
          ? textMutedDark
          : textMutedLight;
}

class ErpSpacing {
  ErpSpacing._();
  static const double xxs = 4;
  static const double xs = 8;
  static const double sm = 12;
  static const double md = 16;
  static const double lg = 24;
  static const double xl = 32;
}

class ErpRadius {
  ErpRadius._();
  static const double sm = 8;
  static const double md = 10;
  static const double lg = 14;
  static const double xl = 18;
  static const double pill = 999;

  static double cardOf(BuildContext context) =>
      ErpThemeRuntime.of(context).cardRadius;
  static double controlOf(BuildContext context) =>
      (ErpThemeRuntime.of(context).cardRadius * 0.72).clamp(4.0, 18.0);
}

class ErpShadows {
  ErpShadows._();

  static List<BoxShadow> card(BuildContext context) {
    if (!ErpThemeRuntime.of(context).enableShadows) return const [];
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return [
      BoxShadow(
        color: Colors.black.withValues(alpha: isDark ? 0.28 : 0.04),
        blurRadius: 12,
        offset: const Offset(0, 4),
      ),
    ];
  }

  static List<BoxShadow> brandGlow({double alpha = 0.28, Color? color}) => [
        BoxShadow(
          color: (color ?? ErpColors.primary).withValues(alpha: alpha),
          blurRadius: 16,
          offset: const Offset(0, 6),
        ),
      ];

  static List<BoxShadow> popover(BuildContext context) => [
        BoxShadow(
          color: Colors.black.withValues(alpha: 0.12),
          blurRadius: 20,
          offset: const Offset(0, 8),
        ),
      ];

  static List<BoxShadow> modal(BuildContext context) => [
        BoxShadow(
          color: Colors.black.withValues(alpha: 0.22),
          blurRadius: 32,
          offset: const Offset(0, 14),
        ),
      ];
}

class ErpTypography {
  ErpTypography._();

  static TextStyle h1(BuildContext context) => TextStyle(
        fontSize: 22,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.4,
        color: ErpColors.textPrimary(context),
      );
  static TextStyle h2(BuildContext context) => TextStyle(
        fontSize: 16,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.25,
        color: ErpColors.textPrimary(context),
      );
  static TextStyle h3(BuildContext context) => TextStyle(
        fontSize: 13.5,
        fontWeight: FontWeight.w600,
        color: ErpColors.textPrimary(context),
      );
  static TextStyle body(BuildContext context) => TextStyle(
        fontSize: 13,
        fontWeight: FontWeight.w400,
        color: ErpColors.textPrimary(context),
      );
  static TextStyle caption(BuildContext context) => TextStyle(
        fontSize: 12,
        fontWeight: FontWeight.w400,
        color: ErpColors.textMuted(context),
      );
  static TextStyle micro(BuildContext context) => TextStyle(
        fontSize: 10.5,
        fontWeight: FontWeight.w700,
        letterSpacing: 0.7,
        color: ErpColors.textMuted(context),
      );
  static TextStyle metricValue(BuildContext context) => TextStyle(
        fontSize: 24,
        fontWeight: FontWeight.w700,
        letterSpacing: -0.6,
        fontFeatures: const [FontFeature.tabularFigures()],
        color: ErpColors.textPrimary(context),
      );
  static TextStyle tabular(BuildContext context,
          {FontWeight weight = FontWeight.w500}) =>
      TextStyle(
        fontSize: 13,
        fontWeight: weight,
        fontFeatures: const [FontFeature.tabularFigures()],
        color: ErpColors.textPrimary(context),
      );
}
