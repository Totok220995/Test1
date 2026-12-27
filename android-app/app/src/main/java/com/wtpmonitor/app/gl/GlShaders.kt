package com.wtpmonitor.app.gl

import android.opengl.GLES30
import android.util.Log

/**
 * AAA-style mobile GLSL ES 3.0 shader suite:
 * - Cook-Torrance GGX PBR lighting + dFdx/dFdy tangent-space normal mapping
 * - 16-tap rotated Poisson Disk PCF shadows with slope-scaled bias
 * - Dual-scrolling animated water ripples + sky Fresnel reflections
 * - Procedural ground macro-variation (breaks tiling from high altitude)
 * - Foliage wind sway + backlit subsurface translucency + cloth flag waves
 * - Rayleigh aerial perspective haze & atmospheric sky dome with lit fBM clouds
 * - HDR offscreen bloom (bright-extract + separable Gaussian blur + ACES composite)
 */
object GlShaders {
    private const val TAG = "WtpGlShaders"

    fun compileProgram(vsSrc: String, fsSrc: String): Int {
        val vs = compileShader(GLES30.GL_VERTEX_SHADER, vsSrc)
        val fs = compileShader(GLES30.GL_FRAGMENT_SHADER, fsSrc)
        val prog = GLES30.glCreateProgram()
        GLES30.glAttachShader(prog, vs)
        GLES30.glAttachShader(prog, fs)
        GLES30.glLinkProgram(prog)
        val status = IntArray(1)
        GLES30.glGetProgramiv(prog, GLES30.GL_LINK_STATUS, status, 0)
        if (status[0] == 0) {
            Log.e(TAG, "Program link error: ${GLES30.glGetProgramInfoLog(prog)}")
        }
        GLES30.glDeleteShader(vs)
        GLES30.glDeleteShader(fs)
        return prog
    }

    private fun compileShader(type: Int, src: String): Int {
        val s = GLES30.glCreateShader(type)
        GLES30.glShaderSource(s, src)
        GLES30.glCompileShader(s)
        val status = IntArray(1)
        GLES30.glGetShaderiv(s, GLES30.GL_COMPILE_STATUS, status, 0)
        if (status[0] == 0) {
            Log.e(TAG, "Shader compile error ($type): ${GLES30.glGetShaderInfoLog(s)}")
        }
        return s
    }

    const val LIT_VS = """#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec3 aColor;

uniform mat4 uModel;
uniform mat4 uViewProj;
uniform mat4 uLightVP;
uniform vec2 uUvOffset;
uniform float uTime;
uniform float uWindStrength;
uniform float uClothFlag;

out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vNormal;
out vec2 vUv;
out vec3 vColor;
out vec4 vShadowPos;

void main() {
    vec3 p = aPos;
    vec3 n = aNormal;
    if (uClothFlag > 0.5 && uClothFlag < 1.5) {
        // Mode 1: Waving cloth flag
        float wgt = clamp(aUv.x, 0.0, 1.0);
        float w1 = sin(aUv.x * 7.5 - uTime * 5.2) * 0.16 * wgt;
        float w2 = cos(aUv.x * 13.0 - uTime * 7.4 + aUv.y * 2.5) * 0.055 * wgt;
        p.z += w1 + w2;
        p.y += sin(aUv.x * 4.5 - uTime * 3.1) * 0.03 * wgt;
        n = normalize(vec3(-0.35 * wgt * cos(aUv.x * 7.5 - uTime * 5.2), 0.0, 1.0));
    } else if (uClothFlag > 1.5 && uClothFlag < 2.5) {
        // Mode 2: Living fish S-curve swimming undulation along +X head -> -X tail
        float back = clamp((0.36 - p.x) / 0.92, 0.0, 1.0);
        float amp = back * back * 0.145;
        float ph = uTime * 9.5 + p.x * 5.8;
        p.z += sin(ph) * amp;
    } else if (uClothFlag > 2.5) {
        // Mode 3: Eerie river ghost billowing tattered shroud
        float f = clamp(1.0 - p.y / 2.42, 0.0, 1.0);
        float ang = atan(p.z, p.x);
        float sway = sin(uTime * 1.9 + p.y * 2.3) * 0.16 * f * f;
        float flutter = sin(uTime * 2.9 + ang * 4.0 + p.y * 3.2) * 0.055 * f;
        p.x += sway + flutter;
        p.z += cos(uTime * 1.45 + p.y * 2.1) * 0.10 * f * f;
        float breathe = 1.0 + 0.045 * sin(uTime * 2.1 + p.y * 3.8) * f;
        p.x *= breathe;
        p.z *= breathe;
    }
    vLocalPos = p;
    vec4 world = uModel * vec4(p, 1.0);
    if (uWindStrength > 0.001) {
        float h = max(0.0, p.y - 0.8);
        float ph = world.x * 0.24 + world.z * 0.19;
        world.x += sin(uTime * 1.55 + ph + p.y * 0.35) * uWindStrength * h;
        world.z += cos(uTime * 1.2 + ph * 1.25) * uWindStrength * 0.65 * h;
    }
    vWorldPos = world.xyz;
    vNormal = normalize(mat3(uModel) * n);
    vUv = aUv + uUvOffset;
    vColor = aColor;
    vShadowPos = uLightVP * world;
    gl_Position = uViewProj * world;
}
"""

    const val LIT_FS = """#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vNormal;
in vec2 vUv;
in vec3 vColor;
in vec4 vShadowPos;

uniform sampler2D uTex;
uniform sampler2D uNormalMap;
uniform sampler2D uShadowMap;
uniform float uShadowEnabled;
uniform float uShadowMapSize;

uniform vec3 uCamPos;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform float uLightIntensity;
uniform vec3 uHemiSky;
uniform vec3 uHemiGround;
uniform float uHemiIntensity;
uniform vec3 uFogColor;
uniform vec3 uSunGlowColor;
uniform float uFogNear;
uniform float uFogFar;

uniform vec3 uTint;
uniform vec3 uEmissive;
uniform float uAlpha;
uniform float uAlphaCutout;
uniform float uRoughness;
uniform float uMetallic;
uniform float uNormalStrength;
uniform float uMacroVar;
uniform float uIsWater;
uniform float uIsGhost;
uniform float uSubsurface;
uniform float uContactAO;
uniform float uExposure;
uniform float uNightFactor;
uniform float uHdrMode;
uniform float uTime;

out vec4 fragColor;

const float PI = 3.14159265359;

// 16-tap Poisson Disk for silky smooth soft shadows
const vec2 POISSON[16] = vec2[](
    vec2(-0.94201624, -0.39906216),
    vec2( 0.94558609, -0.76890725),
    vec2(-0.09418410, -0.92938870),
    vec2( 0.34495938,  0.29387760),
    vec2(-0.91588581,  0.45771432),
    vec2(-0.81544232, -0.87912464),
    vec2(-0.38277543,  0.27676845),
    vec2( 0.97484398,  0.75648379),
    vec2( 0.44323325, -0.97511554),
    vec2( 0.53742981, -0.47373420),
    vec2(-0.26496911, -0.41893023),
    vec2( 0.79197514,  0.19090188),
    vec2(-0.24188840,  0.99706507),
    vec2(-0.81409955,  0.91437590),
    vec2( 0.19984126,  0.78641367),
    vec2( 0.14383161, -0.14100790)
);

float hash21(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
        mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
        f.y
    );
}

float computeShadow(vec4 sp, float ndl, vec2 fragCoord) {
    if (uShadowEnabled < 0.5) return 0.0;
    vec3 proj = sp.xyz / sp.w;
    proj = proj * 0.5 + 0.5;
    if (proj.z > 0.999 || proj.x < 0.002 || proj.x > 0.998 || proj.y < 0.002 || proj.y > 0.998) {
        return 0.0;
    }
    // Smooth edge fade inside frustum border
    vec2 edgeD = min(proj.xy, 1.0 - proj.xy);
    float fade = smoothstep(0.002, 0.055, min(edgeD.x, edgeD.y));
    float bias = max(0.00045, 0.0018 * (1.0 - ndl));
    float radius = 2.15 / max(uShadowMapSize, 1024.0);
    // Per-pixel rotation angle breaks banding cleanly
    float ang = hash21(fragCoord) * 6.2831853;
    float ca = cos(ang);
    float sa = sin(ang);
    mat2 rot = mat2(ca, -sa, sa, ca);
    float shadow = 0.0;
    for (int i = 0; i < 16; i++) {
        vec2 off = (rot * POISSON[i]) * radius;
        float d = texture(uShadowMap, proj.xy + off).r;
        shadow += (proj.z - bias > d) ? 1.0 : 0.0;
    }
    return (shadow / 16.0) * fade;
}

vec3 perturbNormal(vec3 N, vec3 pos, vec2 uv, vec3 mapN, float strength) {
    vec3 dp1 = dFdx(pos);
    vec3 dp2 = dFdy(pos);
    vec2 duv1 = dFdx(uv);
    vec2 duv2 = dFdy(uv);
    vec3 dp2perp = cross(dp2, N);
    vec3 dp1perp = cross(N, dp1);
    vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
    vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;
    float invMax = inversesqrt(max(dot(T, T), dot(B, B)) + 1e-8);
    vec3 tn = vec3(mapN.xy * strength, mapN.z);
    return normalize(mat3(T * invMax, B * invMax, N) * tn);
}

// Cook-Torrance GGX PBR BRDF terms
float distributionGGX(float ndh, float rough) {
    float a = rough * rough;
    float a2 = a * a;
    float d = ndh * ndh * (a2 - 1.0) + 1.0;
    return a2 / max(PI * d * d, 0.0001);
}

float geometrySmith(float ndv, float ndl, float rough) {
    float r = rough + 1.0;
    float k = (r * r) / 8.0;
    float gv = ndv / (ndv * (1.0 - k) + k);
    float gl = ndl / (ndl * (1.0 - k) + k);
    return gv * gl;
}

vec3 fresnelSchlick(float cosTheta, vec3 f0) {
    return f0 + (1.0 - f0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

void main() {
    vec4 tex = texture(uTex, vUv);
    if (uAlphaCutout > 0.01 && tex.a < uAlphaCutout) {
        discard;
    }

    vec3 N = normalize(vNormal);
    vec3 V = normalize(uCamPos - vWorldPos);
    if (dot(N, V) < 0.0) N = -N;

    // Eerie translucent river spirit Fresnel rim-glow shader (matches original HTML look!)
    if (uIsGhost > 0.5) {
        float fres = pow(1.0 - abs(dot(N, V)), 1.65);
        float mistFade = smoothstep(-0.04, 0.92, vLocalPos.y);
        float wispy = 0.85 + 0.15 * sin(vLocalPos.y * 8.0 - uTime * 3.6 + atan(vLocalPos.z, vLocalPos.x) * 3.0);
        float outA = uAlpha * (0.14 + 0.86 * fres) * mistFade * wispy;
        vec3 spiritCol = mix(vec3(0.45, 0.72, 0.88), vec3(0.88, 0.98, 1.0), fres) * (0.85 + 0.95 * fres);
        vec3 linGhost = pow(spiritCol, vec3(2.2)) * uExposure;
        if (uHdrMode > 0.5) {
            fragColor = vec4(linGhost, outA);
        } else {
            vec3 mapped = (linGhost * (2.51 * linGhost + 0.03)) / (linGhost * (2.43 * linGhost + 0.59) + 0.14);
            fragColor = vec4(pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.2)), outA);
        }
        return;
    }

    vec3 albedoSrgb = tex.rgb * vColor * uTint;

    // World macro color variation breaks repeating tile look on huge grass fields
    if (uMacroVar > 0.5) {
        float m1 = vnoise(vWorldPos.xz * 0.032);
        float m2 = vnoise(vWorldPos.xz * 0.095 + 17.3);
        float mv = mix(0.84, 1.15, m1 * 0.65 + m2 * 0.35);
        vec3 dryTint = vec3(1.06, 0.99, 0.80);
        albedoSrgb = albedoSrgb * mv * mix(vec3(1.0), dryTint, smoothstep(0.55, 0.9, m1) * 0.35);
    }

    vec3 base = pow(max(albedoSrgb, vec3(0.0001)), vec3(2.2));

    float rough = clamp(uRoughness, 0.05, 1.0);
    float metal = clamp(uMetallic, 0.0, 1.0);

    // Animated falling waterfall stream mode (uIsWater = 2.0)
    if (uIsWater > 1.5) {
        vec2 s1 = vec2(vUv.x, vUv.y - uTime * 2.45);
        vec2 s2 = vec2(vUv.x * 1.45 + 0.3, vUv.y * 1.35 - uTime * 3.15);
        float f1 = texture(uTex, s1).a;
        float f2 = texture(uTex, s2).a;
        vec3 c1 = texture(uTex, s1).rgb;
        float streak = clamp(f1 * 0.62 + f2 * 0.58, 0.0, 1.0);
        float edgeGlow = pow(1.0 - abs(dot(N, V)), 2.2);
        vec3 waterCol = mix(vec3(0.32, 0.72, 0.88), vec3(0.95, 0.99, 1.0), clamp(streak * 0.85 + edgeGlow * 0.45, 0.0, 1.0)) * c1;
        vec3 linStr = pow(waterCol, vec3(2.2)) * (0.55 + 0.65 * uLightIntensity + uNightFactor * 0.45) * uExposure;
        float strA = uAlpha * clamp(0.42 + streak * 0.52 + edgeGlow * 0.25, 0.0, 0.95);
        if (uHdrMode > 0.5) {
            fragColor = vec4(linStr, strA);
        } else {
            vec3 mapped = (linStr * (2.51 * linStr + 0.03)) / (linStr * (2.43 * linStr + 0.59) + 0.14);
            fragColor = vec4(pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.2)), strA);
        }
        return;
    }

    // Tangent-space normal mapping (or dual-scrolling animated wave normals for river/basin water)
    if (uIsWater > 0.5) {
        vec2 wuv1 = vWorldPos.xz * 0.19 + vec2(uTime * 0.028, -uTime * 0.075);
        vec2 wuv2 = vWorldPos.xz * 0.33 + vec2(-uTime * 0.035, -uTime * 0.055);
        vec3 n1 = texture(uNormalMap, wuv1).xyz * 2.0 - 1.0;
        vec3 n2 = texture(uNormalMap, wuv2).xyz * 2.0 - 1.0;
        vec3 blended = normalize(vec3((n1.xy + n2.xy) * 0.55, 1.0));
        N = normalize(vec3(blended.x * 0.68, 1.0, blended.y * 0.68));
        rough = 0.085;
    } else if (uNormalStrength > 0.01) {
        vec3 mapN = texture(uNormalMap, vUv).xyz * 2.0 - 1.0;
        N = perturbNormal(N, vWorldPos, vUv, mapN, uNormalStrength);
    }

    vec3 L = normalize(uLightDir);
    vec3 H = normalize(L + V);

    float ndl = max(dot(N, L), 0.0);
    float ndv = max(dot(N, V), 0.001);
    float ndh = max(dot(N, H), 0.0);
    float hdv = max(dot(H, V), 0.0);

    float shadow = computeShadow(vShadowPos, ndl, gl_FragCoord.xy);
    float ao = 1.0;
    if (uContactAO > 0.01) {
        // Subtle crevice darkening near ground plinths
        ao = mix(1.0 - uContactAO * 0.34, 1.0, smoothstep(0.0, 0.72, max(vWorldPos.y, 0.0)));
    }

    vec3 lightLin = pow(uLightColor, vec3(2.2)) * uLightIntensity;
    vec3 f0 = mix(vec3(0.04), base, metal);

    // Direct Cook-Torrance GGX lighting
    float D = distributionGGX(ndh, rough);
    float G = geometrySmith(ndv, ndl, rough);
    vec3 F = fresnelSchlick(hdv, f0);
    vec3 specBRDF = (D * G * F) / max(4.0 * ndv * ndl, 0.001);
    vec3 kD = (vec3(1.0) - F) * (1.0 - metal);
    vec3 direct = (kD * base / PI + specBRDF) * lightLin * ndl * (1.0 - shadow * 0.78);

    // Hemisphere sky/ground bounce ambient (IBL-lite approximation)
    float hemiMix = N.y * 0.5 + 0.5;
    vec3 skyLin = pow(uHemiSky, vec3(2.2));
    vec3 gndLin = pow(uHemiGround, vec3(2.2));
    vec3 fogLin = pow(uFogColor, vec3(2.2));
    vec3 hemi = mix(gndLin, skyLin, hemiMix) * uHemiIntensity * ao;

    // Fresnel environment reflection (makes steel, glass, water, & painted vehicles gleam!)
    float envFres = pow(1.0 - ndv, 4.0);
    vec3 reflDir = reflect(-V, N);
    vec3 envColor = mix(gndLin * 0.8, mix(fogLin, skyLin, smoothstep(0.0, 0.65, reflDir.y)), smoothstep(-0.15, 0.15, reflDir.y));
    // Crisp specular sun glint inside water/glass reflections
    float sunGlint = pow(max(dot(reflDir, L), 0.0), mix(180.0, 12.0, rough)) * (1.0 - rough) * (1.0 - shadow * 0.85);
    vec3 envRefl = envColor * mix(f0, vec3(1.0), envFres) * (1.0 - rough * 0.82) * (0.45 + 0.55 * metal)
        + lightLin * sunGlint * (uIsWater > 0.5 ? 1.35 : 0.35);

    // Water Fresnel color shift (deep teal looking straight down, sky-blue glancing angle)
    if (uIsWater > 0.5) {
        float wf = clamp(pow(1.0 - ndv, 3.2) * 1.15, 0.0, 0.92);
        base = mix(base, envColor * 1.15, wf * 0.72);
    }

    // Subtle warm backlit translucency on foliage crowns
    vec3 sss = vec3(0.0);
    if (uSubsurface > 0.01) {
        float back = pow(clamp(dot(V, -L), 0.0, 1.0), 3.0);
        sss = base * lightLin * back * uSubsurface * 0.55;
    }

    // Soft warm tungsten night fill across the industrial yard
    float centerDist = length(vWorldPos.xz - vec2(1.0, -9.0));
    float yardFill = uNightFactor * exp(-centerDist * 0.021) * 0.24;
    vec3 nightGlow = vec3(1.0, 0.72, 0.38) * yardFill * base;

    vec3 emLin = pow(max(uEmissive, vec3(0.0)), vec3(2.2));
    vec3 col = hemi * base * (1.0 - metal * 0.65) + direct + envRefl + sss + nightGlow + emLin;

    // Rayleigh-inspired atmospheric aerial perspective toward sun
    float dist = length(uCamPos - vWorldPos);
    float fogK = clamp((dist - uFogNear) / max(uFogFar - uFogNear, 1.0), 0.0, 1.0);
    fogK = fogK * fogK * (3.0 - 2.0 * fogK);
    float sunAmt = pow(max(dot(-V, L), 0.0), 4.0);
    vec3 aerialCol = mix(fogLin, pow(uSunGlowColor, vec3(2.2)), sunAmt * 0.38 * (1.0 - uNightFactor));
    col = mix(col, aerialCol, fogK);

    if (uHdrMode > 0.5) {
        // Output linear HDR directly for offscreen Bloom + ACES composite pass
        fragColor = vec4(max(col * uExposure, vec3(0.0)), tex.a * uAlpha);
    } else {
        // Direct ACES Filmic tone mapping + sRGB gamma (fallback path)
        col *= uExposure;
        col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
        col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
        fragColor = vec4(col, tex.a * uAlpha);
    }
}
"""

    const val SHADOW_VS = """#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec2 aUv;
uniform mat4 uModel;
uniform mat4 uLightVP;
out vec2 vUv;
void main() {
    vUv = aUv;
    gl_Position = uLightVP * uModel * vec4(aPos, 1.0);
}
"""

    const val SHADOW_FS = """#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uAlphaCutout;
void main() {
    if (uAlphaCutout > 0.01 && texture(uTex, vUv).a < uAlphaCutout) {
        discard;
    }
}
"""

    const val SKY_VS = """#version 300 es
layout(location = 0) in vec3 aPos;
uniform mat4 uViewProj;
uniform vec3 uCamPos;
out vec3 vDir;
void main() {
    vDir = normalize(aPos);
    vec3 world = aPos * 420.0 + uCamPos;
    vec4 clip = uViewProj * vec4(world, 1.0);
    gl_Position = clip.xyww;
}
"""

    const val SKY_FS = """#version 300 es
precision highp float;
in vec3 vDir;

uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uZenColor;
uniform vec3 uHorColor;
uniform vec3 uGroundColor;
uniform vec3 uCloudColor;
uniform vec3 uSunColor;
uniform float uSunAmt;
uniform float uMoonAmt;
uniform float uStarsAmt;
uniform float uGlowAmt;
uniform float uExposure;
uniform float uHdrMode;
uniform float uTime;

out vec4 fragColor;

float hash2(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float hash3(vec3 p) {
    return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}
float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x),
        mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x),
        f.y
    );
}
float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = p * 2.08 + vec2(7.3, -4.1);
        a *= 0.48;
    }
    return v;
}

void main() {
    vec3 v = normalize(vDir);
    float y = max(v.y, 0.0);
    vec3 c = mix(uHorColor, uZenColor, pow(y, 0.48));

    // Rayleigh/Mie solar glow scatter
    vec3 L = normalize(uSunDir);
    float s = max(dot(v, L), 0.0);
    c += uSunColor * uGlowAmt * (pow(s, 7.0) * 0.58 * (1.0 - y * 0.42) + pow(s, 2.2) * 0.16 * (1.0 - y * 0.6));

    // Crisp circular twinkling pinpoints for night sky stars
    if (uStarsAmt > 0.01 && v.y > 0.0) {
        vec3 sv = v * 210.0;
        vec3 cell = floor(sv);
        vec3 f = fract(sv) - 0.5;
        float r = hash3(cell);
        if (r > 0.985) {
            vec3 off = vec3(hash3(cell + 1.7), hash3(cell + 3.1), hash3(cell + 5.3)) - 0.5;
            float d = length(f - off * 0.45);
            float star = smoothstep(0.26, 0.03, d);
            float tw = 0.65 + 0.35 * sin(uTime * 2.2 + r * 95.0);
            float mag = smoothstep(0.985, 1.0, r) * 0.85 + 0.25;
            c += vec3(0.86, 0.93, 1.0) * star * mag * tw * uStarsAmt * smoothstep(0.04, 0.32, v.y);
        }
    }

    // Layered volumetric-feeling clouds with sun-lit rims
    vec2 cp = v.xz / (v.y + 0.21) * 1.38 + vec2(uTime * 0.0085, uTime * 0.0042);
    float dens = fbm(cp);
    float densLit = fbm(cp + L.xz * 0.09);
    float litFactor = clamp(0.65 + (dens - densLit) * 2.4, 0.25, 1.25);
    float cm = smoothstep(0.49, 0.78, dens) * smoothstep(0.0, 0.2, v.y);
    vec3 cloudShaded = mix(uCloudColor * 0.72, mix(uCloudColor, uSunColor * 1.15, pow(s, 3.0) * uGlowAmt * 0.55), clamp(litFactor, 0.0, 1.0));
    c = mix(c, cloudShaded, cm * 0.88);

    // Crisp sun disc + corona
    c += uSunColor * (pow(s, 620.0) * 2.6 + pow(s, 20.0) * 0.2) * uSunAmt * (1.0 - cm * 0.78);

    // Crisp moon disc + soft halo
    float m = dot(v, normalize(uMoonDir));
    float md = smoothstep(0.99925, 0.99962, m);
    c += vec3(0.95, 0.97, 1.0) * (md * 1.35 + pow(max(m, 0.0), 75.0) * 0.24 + pow(max(m, 0.0), 12.0) * 0.05) * uMoonAmt * (1.0 - cm * 0.8);

    if (v.y < 0.0) {
        c = mix(uHorColor, uGroundColor, min(-v.y * 5.0, 1.0));
    }

    vec3 lin = pow(clamp(c, 0.0, 4.0), vec3(2.2));
    if (uHdrMode > 0.5) {
        fragColor = vec4(lin * uExposure, 1.0);
    } else {
        vec3 outC = lin * uExposure;
        outC = (outC * (2.51 * outC + 0.03)) / (outC * (2.43 * outC + 0.59) + 0.14);
        fragColor = vec4(pow(clamp(outC, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
    }
}
"""

    const val UNLIT_VS = """#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec3 aColor;
uniform mat4 uModel;
uniform mat4 uViewProj;
out vec2 vUv;
out vec3 vColor;
void main() {
    vUv = aUv;
    vColor = aColor;
    gl_Position = uViewProj * uModel * vec4(aPos, 1.0);
}
"""

    const val UNLIT_FS = """#version 300 es
precision mediump float;
in vec2 vUv;
in vec3 vColor;
uniform sampler2D uTex;
uniform vec3 uTint;
uniform float uAlpha;
out vec4 fragColor;
void main() {
    vec4 t = texture(uTex, vUv);
    fragColor = vec4(t.rgb * vColor * uTint, t.a * uAlpha);
}
"""

    // Full-screen quad vertex shader for HDR Bloom & Post-Processing
    const val POST_VS = """#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
}
"""

    // Soft-knee bright pass extraction
    const val BRIGHT_FS = """#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uScene;
uniform float uThreshold;
out vec4 fragColor;
void main() {
    vec3 c = texture(uScene, vUv).rgb;
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float soft = clamp((lum - uThreshold) / max(lum, 0.001), 0.0, 1.0);
    fragColor = vec4(c * soft * smoothstep(uThreshold * 0.75, uThreshold * 1.45, lum), 1.0);
}
"""

    // 9-tap separable Gaussian blur
    const val BLUR_FS = """#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uInput;
uniform vec2 uDir;
out vec4 fragColor;
void main() {
    vec3 sum = texture(uInput, vUv).rgb * 0.227027;
    sum += texture(uInput, vUv + uDir * 1.384615).rgb * 0.316216;
    sum += texture(uInput, vUv - uDir * 1.384615).rgb * 0.316216;
    sum += texture(uInput, vUv + uDir * 3.230769).rgb * 0.070270;
    sum += texture(uInput, vUv - uDir * 3.230769).rgb * 0.070270;
    fragColor = vec4(sum, 1.0);
}
"""

    // Final HDR Composite: Bloom + ACES Filmic Tone Map + Subtle Vignette & Vibrance Grading
    const val COMPOSITE_FS = """#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uBloomStrength;
out vec4 fragColor;

void main() {
    vec3 scene = texture(uScene, vUv).rgb;
    vec3 bloom = texture(uBloom, vUv).rgb;
    vec3 col = scene + bloom * uBloomStrength;

    // ACES Filmic Tone Mapping
    col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
    col = clamp(col, 0.0, 1.0);

    // Subtle filmic contrast & natural saturation lift
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(lum), col, 1.12);
    col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));

    // Gentle edge vignette for depth focus
    vec2 d = (vUv - 0.5) * vec2(1.05, 1.0);
    float vig = 1.0 - smoothstep(0.45, 0.92, length(d)) * 0.22;
    col *= vig;

    fragColor = vec4(col, 1.0);
}
"""
}
