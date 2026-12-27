package com.wtpmonitor.app.gl

import android.opengl.GLES30
import android.opengl.GLSurfaceView
import android.opengl.Matrix
import com.wtpmonitor.app.data.Area
import com.wtpmonitor.app.data.PumpState
import com.wtpmonitor.app.data.ShiftSchedule
import com.wtpmonitor.app.data.TodMode
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.Calendar
import java.util.concurrent.ConcurrentHashMap
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.round
import kotlin.math.sin

enum class QualityMode(val label: String) {
    RINGAN("Ringan"),
    TINGGI("Tinggi"),
    ULTRA("Ultra")
}

enum class ScreenLabelKind {
    SELECTED_PUMP,
    OPERATOR,
    PUMP,
    ZONE,
    FACILITY
}

data class ScreenLabel(
    val id: String,
    val text: String,
    val subText: String = "",
    val x: Float,
    val y: Float,
    val bgArgb: Long,
    val fgArgb: Long,
    val kind: ScreenLabelKind,
    val priority: Int,
    val pumpKey: String? = null,
    val zoneId: String? = null,
    val dotArgb: Long? = null
)

data class CameraPreset3D(
    val id: String,
    val label: String,
    val target: Vec3f,
    val r: Float,
    val az: Float,
    val pol: Float
)

data class TodSnapshot(
    val label: String,
    val clockText: String,
    val isNight: Boolean
)

/**
 * AAA-style native OpenGL ES 3.0 renderer for WTP Monitor:
 * - Cook-Torrance GGX PBR + dFdx/dFdy tangent normal maps + anisotropic filtering
 * - Up to 3072x3072 16-tap rotated Poisson Disk PCF soft shadows
 * - Multisampled HDR offscreen FBO (4x MSAA resolve) + Separable Gaussian Bloom + ACES composite
 *   (gracefully falling back to native 4x MSAA backbuffer if a GPU lacks float render targets)
 * - Rising Indofood chimney steam, animated boom gate, waving cloth flag, flapping birds,
 *   truck headlight beams, dual-wave animated water, & non-overlapping projected labels.
 */
class WtpGlRenderer(
    private val onLabelsUpdated: (List<ScreenLabel>) -> Unit,
    private val onTodSnapshot: (TodSnapshot) -> Unit,
    private val onFirstFrameReady: () -> Unit = {}
) : GLSurfaceView.Renderer {

    private var litProg = 0
    private var shadowProg = 0
    private var skyProg = 0
    private var unlitProg = 0
    private var brightProg = 0
    private var blurProg = 0
    private var compProg = 0

    // Shadow map FBO
    private var shadowSize = 2048
    private var shadowFbo = 0
    private var shadowTex = 0
    private var shadowAvailable = false

    // Offscreen MSAA HDR + Bloom pipeline
    private var hdrReady = false
    private var msaaFbo = 0
    private var msaaColorRb = 0
    private var msaaDepthRb = 0
    private var resolveFbo = 0
    private var resolveTex = 0
    private var bloomW = 1
    private var bloomH = 1
    private val bloomFbo = IntArray(2)
    private val bloomTex = IntArray(2)
    private var quadVao = 0
    private var quadVbo = 0

    private var textures: GlTextures.TextureSet? = null
    private var scene: WtpScene? = null
    private var firstFrameNotified = false

    // LIT uniforms
    private var lModel = -1; private var lViewProj = -1; private var lLightVP = -1
    private var lUvOff = -1; private var lTime = -1; private var lWind = -1; private var lCloth = -1
    private var lTex = -1; private var lNormalMap = -1; private var lShadowMap = -1
    private var lShadowEn = -1; private var lShadowSize = -1
    private var lCamPos = -1; private var lLightDir = -1; private var lLightCol = -1
    private var lLightInt = -1; private var lHemiSky = -1; private var lHemiGnd = -1
    private var lHemiInt = -1; private var lFogCol = -1; private var lSunGlow = -1
    private var lFogNear = -1; private var lFogFar = -1
    private var lTint = -1; private var lEmissive = -1; private var lAlpha = -1; private var lAlphaCut = -1
    private var lRough = -1; private var lMetal = -1; private var lNormalStr = -1
    private var lMacro = -1; private var lWater = -1; private var lIsGhost = -1; private var lSubsurf = -1
    private var lContactAO = -1; private var lExposure = -1; private var lNightFactor = -1
    private var lHdrMode = -1

    // SHADOW uniforms
    private var sModel = -1; private var sLightVP = -1; private var sTex = -1; private var sAlphaCut = -1

    // SKY uniforms
    private var kViewProj = -1; private var kCamPos = -1; private var kSunDir = -1
    private var kMoonDir = -1; private var kZen = -1; private var kHor = -1
    private var kGnd = -1; private var kCloud = -1; private var kSunCol = -1
    private var kSunAmt = -1; private var kMoonAmt = -1; private var kStarsAmt = -1
    private var kGlowAmt = -1; private var kExposure = -1; private var kHdrMode = -1; private var kTime = -1

    // UNLIT uniforms
    private var uModel = -1; private var uViewProj = -1; private var uTex = -1
    private var uTint = -1; private var uAlpha = -1

    // POST uniforms
    private var bScene = -1; private var bThresh = -1
    private var gInput = -1; private var gDir = -1
    private var cScene = -1; private var cBloom = -1; private var cBloomStr = -1

    // Viewport & matrices
    private var viewW = 1
    private var viewH = 1
    private val projM = FloatArray(16)
    private val viewM = FloatArray(16)
    private val viewProjM = FloatArray(16)
    private val lightViewM = FloatArray(16)
    private val lightProjM = FloatArray(16)
    private val lightVPM = FloatArray(16)
    private val modelM = FloatArray(16)
    private val tmpVec = FloatArray(4)
    private val outVec = FloatArray(4)

    // Smooth inertial camera
    @Volatile private var camAz = 0.50f
    @Volatile private var camPol = 0.96f
    @Volatile private var camR = 52f
    @Volatile private var camTx = 0f
    @Volatile private var camTy = 1.6f
    @Volatile private var camTz = -27f

    @Volatile private var tgtAz = 0.50f
    @Volatile private var tgtPol = 0.96f
    @Volatile private var tgtR = 52f
    @Volatile private var tgtX = 0f
    @Volatile private var tgtY = 1.6f
    @Volatile private var tgtZ = -27f

    private var lastArea: Area? = null
    @Volatile private var activeArea: Area = Area.WWT
    @Volatile private var todMode: TodMode = TodMode.AUTO
    @Volatile private var qualityMode: QualityMode = QualityMode.ULTRA
    @Volatile private var nowMillis: Long = System.currentTimeMillis()
    @Volatile private var showLabels: Boolean = true
    @Volatile private var xrayPipes: Boolean = false
    @Volatile private var selectedPumpKey: String? = null
    @Volatile private var selectedZoneId: String? = null
    @Volatile private var dutyName: String = "-"
    @Volatile private var dutyColorHex: Long = 0xFF2F86EE

    private val pumpStates = ConcurrentHashMap<String, PumpState>()

    private var startNano = System.nanoTime()
    private var lastFrameNano = System.nanoTime()
    private var elapsed = 0f
    private var lastLabelPushMs = 0L
    private var lastTodPushMs = 0L
    private var lastVpPushSig = 0f
    private var eyeX = 0f; private var eyeY = 20f; private var eyeZ = 20f

    // Reusable lighting arrays
    private val zenCol = FloatArray(3)
    private val horCol = FloatArray(3)
    private val gndCol = FloatArray(3)
    private val cloudCol = FloatArray(3)
    private val hemiSkyCol = FloatArray(3)
    private val hemiGndCol = FloatArray(3)
    private val lightCol = FloatArray(3)
    private val fogCol = FloatArray(3)
    private val sunCol = FloatArray(3)
    private val sunGlowCol = FloatArray(3)
    private val sunDir = FloatArray(3)
    private val moonDir = FloatArray(3)
    private val lightDir = FloatArray(3)

    private val whiteRgb = floatArrayOf(1f, 1f, 1f)
    private val blackRgb = floatArrayOf(0f, 0f, 0f)
    private val tmpRgb = FloatArray(3)
    private val tmpEm = FloatArray(3)

    private val workerPathA = listOf(
        Vec3f(-14f, 0.02f, 2.2f), Vec3f(10f, 0.02f, 2.2f),
        Vec3f(10f, 0.02f, 15.6f), Vec3f(-14f, 0.02f, 15.6f)
    )
    private val workerPathB = listOf(
        Vec3f(-14f, 0.02f, -32.6f), Vec3f(18f, 0.02f, -32.6f),
        Vec3f(18f, 0.02f, -43.5f), Vec3f(-14f, 0.02f, -43.5f)
    )
    private val truckLoop = listOf(
        Vec3f(-17f, 0.02f, 43.5f),
        Vec3f(-17f, 0.02f, 2.6f),
        Vec3f(17f, 0.02f, 2.6f),
        Vec3f(17f, 0.02f, -20.5f),
        Vec3f(17f, 0.02f, 2.6f),
        Vec3f(-17f, 0.02f, 2.6f)
    )

    fun updateState(
        area: Area,
        pumps: Map<String, PumpState>,
        tod: TodMode,
        quality: QualityMode,
        nowMs: Long,
        labelsVisible: Boolean,
        xray: Boolean,
        selPump: String?,
        selZone: String?
    ) {
        val areaChanged = lastArea != area
        lastArea = area
        activeArea = area
        todMode = tod
        qualityMode = quality
        nowMillis = nowMs
        showLabels = labelsVisible
        xrayPipes = xray
        selectedPumpKey = selPump
        selectedZoneId = selZone

        pumps.forEach { (k, v) -> pumpStates[k] = v }
        val duty = ShiftSchedule.dutyAt(area, nowMs)
        dutyName = duty.name
        dutyColorHex = duty.shift.colorHex

        if (areaChanged) {
            applyPreset("miring")
        }
    }

    fun applyPreset(id: String) {
        val p = presetsFor(activeArea).firstOrNull { it.id == id } ?: return
        flyTo(p.target, p.r, p.az, p.pol)
    }

    fun flyTo(target: Vec3f, r: Float, az: Float, pol: Float) {
        tgtX = target.x.coerceIn(-44f, 44f)
        tgtY = target.y.coerceIn(0f, 12f)
        tgtZ = target.z.coerceIn(-52f, 46f)
        tgtR = r.coerceIn(9f, 128f)
        tgtAz = az
        tgtPol = pol.coerceIn(0.18f, 1.44f)
    }

    fun orbit(dxPx: Float, dyPx: Float) {
        tgtAz -= dxPx * 0.0066f
        tgtPol = (tgtPol - dyPx * 0.0054f).coerceIn(0.18f, 1.44f)
    }

    fun zoomBy(factor: Float) {
        tgtR = (tgtR * factor).coerceIn(9f, 128f)
    }

    fun pan(dxPx: Float, dyPx: Float) {
        val scale = tgtR * 0.00145f
        val fwdX = -sin(camAz)
        val fwdZ = -cos(camAz)
        val rightX = cos(camAz)
        val rightZ = -sin(camAz)
        tgtX = (tgtX - (rightX * dxPx - fwdX * dyPx) * scale).coerceIn(-44f, 44f)
        tgtZ = (tgtZ - (rightZ * dxPx - fwdZ * dyPx) * scale).coerceIn(-52f, 46f)
    }

    fun pickPump(px: Float, py: Float, density: Float): String? {
        val sc = scene ?: return null
        val maxDist = 44f * density
        var bestKey: String? = null
        var bestD = maxDist
        val areaKeys = if (activeArea == Area.WWT) {
            setOf("INF1", "INF2", "PIT1", "PIT2", "SEC1", "SEC2")
        } else {
            setOf("SUM1", "SUM2", "SUM3", "SUM4", "DIS1", "DIS2", "UV1", "UV2")
        }
        sc.pumpHandles.forEach { h ->
            val sp = project(h.focus.x, h.focus.y + 0.35f, h.focus.z) ?: return@forEach
            val d = hypot(sp.first - px, sp.second - py)
            val bias = if (h.key in areaKeys) 0f else 12f * density
            if (d + bias < bestD) {
                bestD = d + bias
                bestKey = h.key
            }
        }
        return bestKey
    }

    override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
        firstFrameNotified = false
        GLES30.glEnable(GLES30.GL_DEPTH_TEST)
        GLES30.glDepthFunc(GLES30.GL_LESS)
        GLES30.glDisable(GLES30.GL_CULL_FACE)
        GLES30.glClearColor(0.55f, 0.72f, 0.88f, 1f)

        litProg = GlShaders.compileProgram(GlShaders.LIT_VS, GlShaders.LIT_FS)
        shadowProg = GlShaders.compileProgram(GlShaders.SHADOW_VS, GlShaders.SHADOW_FS)
        skyProg = GlShaders.compileProgram(GlShaders.SKY_VS, GlShaders.SKY_FS)
        unlitProg = GlShaders.compileProgram(GlShaders.UNLIT_VS, GlShaders.UNLIT_FS)
        brightProg = GlShaders.compileProgram(GlShaders.POST_VS, GlShaders.BRIGHT_FS)
        blurProg = GlShaders.compileProgram(GlShaders.POST_VS, GlShaders.BLUR_FS)
        compProg = GlShaders.compileProgram(GlShaders.POST_VS, GlShaders.COMPOSITE_FS)
        cacheUniforms()
        createFullscreenQuad()

        textures?.dispose()
        textures = GlTextures.createAll(highRes = qualityMode != QualityMode.RINGAN)

        scene?.dispose()
        scene = WtpSceneBuilder.build { key -> pumpStates[key]?.isActiveRun == true }

        val maxTexBuf = IntArray(1)
        GLES30.glGetIntegerv(GLES30.GL_MAX_TEXTURE_SIZE, maxTexBuf, 0)
        shadowSize = when {
            qualityMode == QualityMode.ULTRA && maxTexBuf[0] >= 3072 -> 3072
            maxTexBuf[0] >= 2048 -> 2048
            else -> 1024
        }
        setupShadowMap()

        startNano = System.nanoTime()
        lastFrameNano = startNano
        elapsed = 0f
    }

    private fun cacheUniforms() {
        lModel = GLES30.glGetUniformLocation(litProg, "uModel")
        lViewProj = GLES30.glGetUniformLocation(litProg, "uViewProj")
        lLightVP = GLES30.glGetUniformLocation(litProg, "uLightVP")
        lUvOff = GLES30.glGetUniformLocation(litProg, "uUvOffset")
        lTime = GLES30.glGetUniformLocation(litProg, "uTime")
        lWind = GLES30.glGetUniformLocation(litProg, "uWindStrength")
        lCloth = GLES30.glGetUniformLocation(litProg, "uClothFlag")
        lTex = GLES30.glGetUniformLocation(litProg, "uTex")
        lNormalMap = GLES30.glGetUniformLocation(litProg, "uNormalMap")
        lShadowMap = GLES30.glGetUniformLocation(litProg, "uShadowMap")
        lShadowEn = GLES30.glGetUniformLocation(litProg, "uShadowEnabled")
        lShadowSize = GLES30.glGetUniformLocation(litProg, "uShadowMapSize")
        lCamPos = GLES30.glGetUniformLocation(litProg, "uCamPos")
        lLightDir = GLES30.glGetUniformLocation(litProg, "uLightDir")
        lLightCol = GLES30.glGetUniformLocation(litProg, "uLightColor")
        lLightInt = GLES30.glGetUniformLocation(litProg, "uLightIntensity")
        lHemiSky = GLES30.glGetUniformLocation(litProg, "uHemiSky")
        lHemiGnd = GLES30.glGetUniformLocation(litProg, "uHemiGround")
        lHemiInt = GLES30.glGetUniformLocation(litProg, "uHemiIntensity")
        lFogCol = GLES30.glGetUniformLocation(litProg, "uFogColor")
        lSunGlow = GLES30.glGetUniformLocation(litProg, "uSunGlowColor")
        lFogNear = GLES30.glGetUniformLocation(litProg, "uFogNear")
        lFogFar = GLES30.glGetUniformLocation(litProg, "uFogFar")
        lTint = GLES30.glGetUniformLocation(litProg, "uTint")
        lEmissive = GLES30.glGetUniformLocation(litProg, "uEmissive")
        lAlpha = GLES30.glGetUniformLocation(litProg, "uAlpha")
        lAlphaCut = GLES30.glGetUniformLocation(litProg, "uAlphaCutout")
        lRough = GLES30.glGetUniformLocation(litProg, "uRoughness")
        lMetal = GLES30.glGetUniformLocation(litProg, "uMetallic")
        lNormalStr = GLES30.glGetUniformLocation(litProg, "uNormalStrength")
        lMacro = GLES30.glGetUniformLocation(litProg, "uMacroVar")
        lWater = GLES30.glGetUniformLocation(litProg, "uIsWater")
        lIsGhost = GLES30.glGetUniformLocation(litProg, "uIsGhost")
        lSubsurf = GLES30.glGetUniformLocation(litProg, "uSubsurface")
        lContactAO = GLES30.glGetUniformLocation(litProg, "uContactAO")
        lExposure = GLES30.glGetUniformLocation(litProg, "uExposure")
        lNightFactor = GLES30.glGetUniformLocation(litProg, "uNightFactor")
        lHdrMode = GLES30.glGetUniformLocation(litProg, "uHdrMode")

        sModel = GLES30.glGetUniformLocation(shadowProg, "uModel")
        sLightVP = GLES30.glGetUniformLocation(shadowProg, "uLightVP")
        sTex = GLES30.glGetUniformLocation(shadowProg, "uTex")
        sAlphaCut = GLES30.glGetUniformLocation(shadowProg, "uAlphaCutout")

        kViewProj = GLES30.glGetUniformLocation(skyProg, "uViewProj")
        kCamPos = GLES30.glGetUniformLocation(skyProg, "uCamPos")
        kSunDir = GLES30.glGetUniformLocation(skyProg, "uSunDir")
        kMoonDir = GLES30.glGetUniformLocation(skyProg, "uMoonDir")
        kZen = GLES30.glGetUniformLocation(skyProg, "uZenColor")
        kHor = GLES30.glGetUniformLocation(skyProg, "uHorColor")
        kGnd = GLES30.glGetUniformLocation(skyProg, "uGroundColor")
        kCloud = GLES30.glGetUniformLocation(skyProg, "uCloudColor")
        kSunCol = GLES30.glGetUniformLocation(skyProg, "uSunColor")
        kSunAmt = GLES30.glGetUniformLocation(skyProg, "uSunAmt")
        kMoonAmt = GLES30.glGetUniformLocation(skyProg, "uMoonAmt")
        kStarsAmt = GLES30.glGetUniformLocation(skyProg, "uStarsAmt")
        kGlowAmt = GLES30.glGetUniformLocation(skyProg, "uGlowAmt")
        kExposure = GLES30.glGetUniformLocation(skyProg, "uExposure")
        kHdrMode = GLES30.glGetUniformLocation(skyProg, "uHdrMode")
        kTime = GLES30.glGetUniformLocation(skyProg, "uTime")

        uModel = GLES30.glGetUniformLocation(unlitProg, "uModel")
        uViewProj = GLES30.glGetUniformLocation(unlitProg, "uViewProj")
        uTex = GLES30.glGetUniformLocation(unlitProg, "uTex")
        uTint = GLES30.glGetUniformLocation(unlitProg, "uTint")
        uAlpha = GLES30.glGetUniformLocation(unlitProg, "uAlpha")

        bScene = GLES30.glGetUniformLocation(brightProg, "uScene")
        bThresh = GLES30.glGetUniformLocation(brightProg, "uThreshold")
        gInput = GLES30.glGetUniformLocation(blurProg, "uInput")
        gDir = GLES30.glGetUniformLocation(blurProg, "uDir")
        cScene = GLES30.glGetUniformLocation(compProg, "uScene")
        cBloom = GLES30.glGetUniformLocation(compProg, "uBloom")
        cBloomStr = GLES30.glGetUniformLocation(compProg, "uBloomStrength")
    }

    private fun createFullscreenQuad() {
        val verts = floatArrayOf(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f)
        val vaos = IntArray(1)
        val vbos = IntArray(1)
        GLES30.glGenVertexArrays(1, vaos, 0)
        GLES30.glGenBuffers(1, vbos, 0)
        quadVao = vaos[0]; quadVbo = vbos[0]
        GLES30.glBindVertexArray(quadVao)
        val fb = ByteBuffer.allocateDirect(verts.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer().apply {
            put(verts); position(0)
        }
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, quadVbo)
        GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, verts.size * 4, fb, GLES30.GL_STATIC_DRAW)
        GLES30.glEnableVertexAttribArray(0)
        GLES30.glVertexAttribPointer(0, 2, GLES30.GL_FLOAT, false, 8, 0)
        GLES30.glBindVertexArray(0)
    }

    private fun setupShadowMap() {
        shadowAvailable = tryInitShadowFbo(GLES30.GL_DEPTH_COMPONENT24) ||
            tryInitShadowFbo(GLES30.GL_DEPTH_COMPONENT16)
    }

    private fun tryInitShadowFbo(internalFmt: Int): Boolean {
        if (shadowFbo != 0) GLES30.glDeleteFramebuffers(1, intArrayOf(shadowFbo), 0)
        if (shadowTex != 0) GLES30.glDeleteTextures(1, intArrayOf(shadowTex), 0)

        val texs = IntArray(1)
        GLES30.glGenTextures(1, texs, 0)
        shadowTex = texs[0]
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, shadowTex)
        val type = if (internalFmt == GLES30.GL_DEPTH_COMPONENT24) GLES30.GL_UNSIGNED_INT else GLES30.GL_UNSIGNED_SHORT
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, internalFmt, shadowSize, shadowSize, 0, GLES30.GL_DEPTH_COMPONENT, type, null)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_NEAREST)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_NEAREST)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)

        val fbos = IntArray(1)
        GLES30.glGenFramebuffers(1, fbos, 0)
        shadowFbo = fbos[0]
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, shadowFbo)
        GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_DEPTH_ATTACHMENT, GLES30.GL_TEXTURE_2D, shadowTex, 0)
        GLES30.glDrawBuffers(1, intArrayOf(GLES30.GL_NONE), 0)
        GLES30.glReadBuffer(GLES30.GL_NONE)
        val status = GLES30.glCheckFramebufferStatus(GLES30.GL_FRAMEBUFFER)
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, 0)
        return status == GLES30.GL_FRAMEBUFFER_COMPLETE
    }

    private fun hasExtension(name: String): Boolean {
        val countBuf = IntArray(1)
        GLES30.glGetIntegerv(GLES30.GL_NUM_EXTENSIONS, countBuf, 0)
        if (countBuf[0] > 0) {
            for (i in 0 until countBuf[0]) {
                if (GLES30.glGetStringi(GLES30.GL_EXTENSIONS, i) == name) return true
            }
        }
        val legacy = GLES30.glGetString(GLES30.GL_EXTENSIONS) ?: ""
        return legacy.contains(name)
    }

    private fun setupHdrPipeline(w: Int, h: Int) {
        releaseHdrPipeline()
        val hasFloatColor = hasExtension("GL_EXT_color_buffer_float") ||
            hasExtension("GL_EXT_color_buffer_half_float")
        if (!hasFloatColor) {
            hdrReady = false
            return
        }

        // Check max MSAA samples supported by driver
        val maxSamplesBuf = IntArray(1)
        GLES30.glGetIntegerv(GLES30.GL_MAX_SAMPLES, maxSamplesBuf, 0)
        val samples = maxSamplesBuf[0].coerceIn(1, 4)

        try {
            // 1. Multisampled HDR renderbuffer FBO (4x MSAA + RGBA16F + DEPTH24)
            val fbos = IntArray(1)
            GLES30.glGenFramebuffers(1, fbos, 0)
            msaaFbo = fbos[0]
            val rbs = IntArray(2)
            GLES30.glGenRenderbuffers(2, rbs, 0)
            msaaColorRb = rbs[0]; msaaDepthRb = rbs[1]

            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, msaaFbo)
            GLES30.glBindRenderbuffer(GLES30.GL_RENDERBUFFER, msaaColorRb)
            GLES30.glRenderbufferStorageMultisample(GLES30.GL_RENDERBUFFER, samples, GLES30.GL_RGBA16F, w, h)
            GLES30.glFramebufferRenderbuffer(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_RENDERBUFFER, msaaColorRb)

            GLES30.glBindRenderbuffer(GLES30.GL_RENDERBUFFER, msaaDepthRb)
            GLES30.glRenderbufferStorageMultisample(GLES30.GL_RENDERBUFFER, samples, GLES30.GL_DEPTH_COMPONENT24, w, h)
            GLES30.glFramebufferRenderbuffer(GLES30.GL_FRAMEBUFFER, GLES30.GL_DEPTH_ATTACHMENT, GLES30.GL_RENDERBUFFER, msaaDepthRb)

            if (GLES30.glCheckFramebufferStatus(GLES30.GL_FRAMEBUFFER) != GLES30.GL_FRAMEBUFFER_COMPLETE) {
                releaseHdrPipeline()
                return
            }

            // 2. Single-sample resolve HDR texture
            val resFbo = IntArray(1)
            GLES30.glGenFramebuffers(1, resFbo, 0)
            resolveFbo = resFbo[0]
            resolveTex = createColorTex(w, h, GLES30.GL_RGBA16F, GLES30.GL_HALF_FLOAT)
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, resolveFbo)
            GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_2D, resolveTex, 0)
            if (GLES30.glCheckFramebufferStatus(GLES30.GL_FRAMEBUFFER) != GLES30.GL_FRAMEBUFFER_COMPLETE) {
                releaseHdrPipeline()
                return
            }

            // 3. Half/quarter resolution ping-pong Bloom buffers
            bloomW = max(64, w / 3)
            bloomH = max(64, h / 3)
            GLES30.glGenFramebuffers(2, bloomFbo, 0)
            for (i in 0..1) {
                bloomTex[i] = createColorTex(bloomW, bloomH, GLES30.GL_RGBA16F, GLES30.GL_HALF_FLOAT)
                GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, bloomFbo[i])
                GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_2D, bloomTex[i], 0)
                if (GLES30.glCheckFramebufferStatus(GLES30.GL_FRAMEBUFFER) != GLES30.GL_FRAMEBUFFER_COMPLETE) {
                    releaseHdrPipeline()
                    return
                }
            }

            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
            hdrReady = true
        } catch (_: Throwable) {
            releaseHdrPipeline()
        }
    }

    private fun createColorTex(w: Int, h: Int, internalFmt: Int, type: Int): Int {
        val t = IntArray(1)
        GLES30.glGenTextures(1, t, 0)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, t[0])
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, internalFmt, w, h, 0, GLES30.GL_RGBA, type, null)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)
        return t[0]
    }

    private fun releaseHdrPipeline() {
        hdrReady = false
        if (msaaFbo != 0) { GLES30.glDeleteFramebuffers(1, intArrayOf(msaaFbo), 0); msaaFbo = 0 }
        if (msaaColorRb != 0) { GLES30.glDeleteRenderbuffers(1, intArrayOf(msaaColorRb), 0); msaaColorRb = 0 }
        if (msaaDepthRb != 0) { GLES30.glDeleteRenderbuffers(1, intArrayOf(msaaDepthRb), 0); msaaDepthRb = 0 }
        if (resolveFbo != 0) { GLES30.glDeleteFramebuffers(1, intArrayOf(resolveFbo), 0); resolveFbo = 0 }
        if (resolveTex != 0) { GLES30.glDeleteTextures(1, intArrayOf(resolveTex), 0); resolveTex = 0 }
        for (i in 0..1) {
            if (bloomFbo[i] != 0) { GLES30.glDeleteFramebuffers(1, intArrayOf(bloomFbo[i]), 0); bloomFbo[i] = 0 }
            if (bloomTex[i] != 0) { GLES30.glDeleteTextures(1, intArrayOf(bloomTex[i]), 0); bloomTex[i] = 0 }
        }
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
    }

    override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
        viewW = max(1, width)
        viewH = max(1, height)
        GLES30.glViewport(0, 0, viewW, viewH)
        val aspect = viewW.toFloat() / viewH.toFloat()
        Matrix.perspectiveM(projM, 0, 44f, aspect, 0.4f, 540f)
        setupHdrPipeline(viewW, viewH)
    }

    override fun onDrawFrame(gl: GL10?) {
        val sc = scene ?: return
        val tx = textures ?: return

        val nowNano = System.nanoTime()
        val dt = ((nowNano - lastFrameNano) / 1_000_000_000f).coerceIn(0.001f, 0.08f)
        lastFrameNano = nowNano
        elapsed = (nowNano - startNano) / 1_000_000_000f

        val useHdr = hdrReady && qualityMode != QualityMode.RINGAN

        // Smooth inertial camera
        val damp = 1f - kotlin.math.exp(-dt * 9.5f)
        camAz += (tgtAz - camAz) * damp
        camPol += (tgtPol - camPol) * damp
        camR += (tgtR - camR) * damp
        camTx += (tgtX - camTx) * damp
        camTy += (tgtY - camTy) * damp
        camTz += (tgtZ - camTz) * damp

        val sinP = sin(camPol)
        eyeX = camTx + camR * sinP * sin(camAz)
        eyeY = camTy + camR * cos(camPol)
        eyeZ = camTz + camR * sinP * cos(camAz)
        Matrix.setLookAtM(viewM, 0, eyeX, eyeY, eyeZ, camTx, camTy, camTz, 0f, 1f, 0f)
        Matrix.multiplyMM(viewProjM, 0, projM, 0, viewM, 0)

        val env = computeEnvironment(resolveHour())
        val nightK = env.nightK
        val nowSys = System.currentTimeMillis()
        if (nowSys - lastTodPushMs > 900L) {
            lastTodPushMs = nowSys
            onTodSnapshot(TodSnapshot(env.label, ShiftSchedule.formatClock(nowMillis), nightK > 0.42f))
        }

        // Texel-snapped directional shadow frustum
        val halfSpan = max(38f, min(74f, camR * 0.94f))
        val snapWorld = (halfSpan * 2f) / shadowSize
        val scx = round(camTx / snapWorld) * snapWorld
        val scz = round(camTz / snapWorld) * snapWorld
        Matrix.setLookAtM(
            lightViewM, 0,
            scx + lightDir[0] * 86f, lightDir[1] * 86f, scz + lightDir[2] * 86f,
            scx, 0f, scz,
            0f, 1f, 0f
        )
        Matrix.orthoM(lightProjM, 0, -halfSpan, halfSpan, -halfSpan, halfSpan, 14f, 188f)
        Matrix.multiplyMM(lightVPM, 0, lightProjM, 0, lightViewM, 0)

        // Dynamic poses
        val truckPose = sampleLoop(truckLoop, (elapsed * 0.030f) % 1f)
        val truckWheelRot = elapsed * 240f
        val distToGate = hypot(truckPose.x - (-17f), truckPose.z - 43.5f)
        val gateLiftDeg = smoothstep(14f, 6f, distToGate) * 78f
        val infOn = isOn("INF1") || isOn("INF2")

        // ---------------- PASS 1: HIGH-RES SHADOW MAP ----------------
        if (shadowAvailable && env.lightInt > 0.05f) {
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, shadowFbo)
            GLES30.glViewport(0, 0, shadowSize, shadowSize)
            GLES30.glClear(GLES30.GL_DEPTH_BUFFER_BIT)
            GLES30.glUseProgram(shadowProg)
            GLES30.glUniformMatrix4fv(sLightVP, 1, false, lightVPM, 0)
            GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
            GLES30.glUniform1i(sTex, 0)
            GLES30.glUniform1f(sAlphaCut, 0f)
            GLES30.glColorMask(false, false, false, false)
            GLES30.glDepthMask(true)
            GLES30.glEnable(GLES30.GL_POLYGON_OFFSET_FILL)
            GLES30.glPolygonOffset(2.2f, 3.2f)

            drawShadowId(sc.concrete)
            drawShadowId(sc.paveMatte)
            drawShadowId(sc.roofMetal)
            drawShadowId(sc.steel)
            drawShadowId(sc.factoryWall)
            drawShadowId(sc.plasterWall)
            drawShadowId(sc.woodDeck)
            drawShadowId(sc.trunksRocks)
            drawShadowId(sc.treeTrunks)
            drawShadowId(sc.pumpStatic)
            if (!xrayPipes) {
                drawShadowId(sc.pipesWater)
                drawShadowId(sc.pipesWaste)
            }
            sc.pumpHandles.forEach { drawShadowId(it.motorMesh) }

            // Alpha-cutout dappled leaf/needle/palm-frond shadows!
            GLES30.glUniform1f(sAlphaCut, 0.44f)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tx.leafCluster)
            drawShadowId(sc.foliage)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tx.pineBough)
            drawShadowId(sc.pineFoliage)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tx.palmFrond)
            drawShadowId(sc.palmFoliage)
            GLES30.glUniform1f(sAlphaCut, 0f)

            setTransRot(3f, 1.72f, -38f, 0f, 1f, 0f, 0f)
            if (infOn) Matrix.rotateM(modelM, 0, elapsed * 58f, 1f, 0f, 0f)
            drawShadowM(sc.rotaryDrum)

            setTransRot(7.5f, 3.74f, -38f, elapsed * 12f, 0f, 1f, 0f)
            drawShadowM(sc.clarifierArm1)
            setTransRot(7f, 3.74f, -26f, -elapsed * 10f, 0f, 1f, 0f)
            drawShadowM(sc.clarifierArm2)

            setTruckMatrix(truckPose)
            drawShadowM(sc.truckBody)

            GLES30.glDisable(GLES30.GL_POLYGON_OFFSET_FILL)
            GLES30.glColorMask(true, true, true, true)
        }

        // ---------------- PASS 2: MAIN PBR SCENE ----------------
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, if (useHdr) msaaFbo else 0)
        GLES30.glViewport(0, 0, viewW, viewH)
        GLES30.glClearColor(horCol[0], horCol[1], horCol[2], 1f)
        GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT or GLES30.GL_DEPTH_BUFFER_BIT)
        GLES30.glDisable(GLES30.GL_CULL_FACE)
        GLES30.glDisable(GLES30.GL_BLEND)
        GLES30.glDepthMask(true)
        GLES30.glDepthFunc(GLES30.GL_LESS)

        GLES30.glUseProgram(litProg)
        GLES30.glUniformMatrix4fv(lViewProj, 1, false, viewProjM, 0)
        GLES30.glUniformMatrix4fv(lLightVP, 1, false, lightVPM, 0)
        GLES30.glUniform1f(lTime, elapsed)
        GLES30.glUniform1f(lShadowEn, if (shadowAvailable && env.lightInt > 0.05f) 1f else 0f)
        GLES30.glUniform1f(lShadowSize, shadowSize.toFloat())
        GLES30.glUniform3f(lCamPos, eyeX, eyeY, eyeZ)
        GLES30.glUniform3fv(lLightDir, 1, lightDir, 0)
        GLES30.glUniform3fv(lLightCol, 1, lightCol, 0)
        GLES30.glUniform1f(lLightInt, env.lightInt)
        GLES30.glUniform3fv(lHemiSky, 1, hemiSkyCol, 0)
        GLES30.glUniform3fv(lHemiGnd, 1, hemiGndCol, 0)
        GLES30.glUniform1f(lHemiInt, env.hemiInt)
        GLES30.glUniform3fv(lFogCol, 1, fogCol, 0)
        GLES30.glUniform3fv(lSunGlow, 1, sunGlowCol, 0)
        GLES30.glUniform1f(lFogNear, 78f)
        GLES30.glUniform1f(lFogFar, 275f)
        GLES30.glUniform1f(lExposure, env.exposure)
        GLES30.glUniform1f(lNightFactor, nightK)
        GLES30.glUniform1f(lHdrMode, if (useHdr) 1f else 0f)
        GLES30.glUniform1f(lCloth, 0f)

        GLES30.glActiveTexture(GLES30.GL_TEXTURE2)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, shadowTex)
        GLES30.glUniform1i(lShadowMap, 2)
        GLES30.glUniform1i(lNormalMap, 1)
        GLES30.glUniform1i(lTex, 0)

        // PBR terrain & architecture batches with dedicated albedo + normal maps
        drawLit(sc.ground, tx.grass.albedo, tx.grass.normal, nStr = 0.85f, rough = 0.94f, metal = 0f, macro = 1f)
        drawLit(sc.hills, tx.grass.albedo, tx.grass.normal, nStr = 0.45f, rough = 0.95f, metal = 0f, macro = 1f)
        drawLit(sc.concrete, tx.concrete.albedo, tx.concrete.normal, nStr = 0.95f, rough = 0.84f, metal = 0f, ao = 0.6f)
        drawLit(sc.asphalt, tx.asphalt.albedo, tx.asphalt.normal, nStr = 1.0f, rough = 0.78f, metal = 0.05f)
        drawLit(sc.paveMatte, tx.white, tx.flatNormal, nStr = 0f, rough = 0.68f, metal = 0.08f, ao = 0.5f)
        drawLit(sc.roofMetal, tx.roofStandingSeam.albedo, tx.roofStandingSeam.normal, nStr = 1.15f, rough = 0.46f, metal = 0.55f)
        drawLit(sc.steel, tx.steelPlate.albedo, tx.steelPlate.normal, nStr = 0.75f, rough = 0.30f, metal = 0.78f, ao = 0.65f)
        drawLit(sc.factoryWall, tx.wallCorrugated.albedo, tx.wallCorrugated.normal, nStr = 1.1f, rough = 0.58f, metal = 0.25f, ao = 0.85f)
        drawLit(sc.plasterWall, tx.plaster.albedo, tx.plaster.normal, nStr = 0.55f, rough = 0.86f, metal = 0f, ao = 0.85f)
        drawLit(sc.woodDeck, tx.woodPlank.albedo, tx.woodPlank.normal, nStr = 1.0f, rough = 0.82f, metal = 0f)
        drawLit(sc.riverMud, tx.mud.albedo, tx.mud.normal, nStr = 1.1f, rough = 0.76f, metal = 0f)
        drawLit(sc.trunksRocks, tx.mud.albedo, tx.mud.normal, nStr = 0.72f, rough = 0.90f, metal = 0f)
        drawLit(sc.treeTrunks, tx.bark.albedo, tx.bark.normal, nStr = 1.05f, rough = 0.92f, metal = 0f)
        // Alpha-cutout botanical foliage (double-sided, matte, backlit translucency, wind sway)
        drawLit(sc.foliage, tx.leafCluster, tx.flatNormal, nStr = 0f, rough = 0.86f, metal = 0f, alphaCut = 0.42f, wind = 0.044f, subsurf = 0.72f)
        drawLit(sc.pineFoliage, tx.pineBough, tx.flatNormal, nStr = 0f, rough = 0.86f, metal = 0f, alphaCut = 0.40f, wind = 0.032f, subsurf = 0.58f)
        drawLit(sc.palmFoliage, tx.palmFrond, tx.flatNormal, nStr = 0f, rough = 0.78f, metal = 0f, alphaCut = 0.40f, wind = 0.068f, subsurf = 0.82f)
        drawLit(sc.pumpStatic, tx.steelPlate.albedo, tx.steelPlate.normal, nStr = 0.4f, rough = 0.36f, metal = 0.56f, ao = 0.4f)

        // Reflective windows (warm glowing office interiors at dusk/night)
        val winGlow = smoothstep(0.18f, 0.85f, nightK)
        tmpEm[0] = 1.0f * winGlow * 0.98f
        tmpEm[1] = 0.78f * winGlow * 0.85f
        tmpEm[2] = 0.40f * winGlow * 0.64f
        drawLit(sc.windows, tx.windowFacade, tx.flatNormal, nStr = 0f, rough = 0.12f, metal = 0.35f, emissive = tmpEm)

        // Illuminated crisp corporate & safety signboards
        val signBoost = 0.16f + nightK * 0.68f
        tmpEm[0] = signBoost; tmpEm[1] = signBoost; tmpEm[2] = signBoost
        drawLit(sc.signIndofood, tx.indofoodSign, tx.flatNormal, nStr = 0f, rough = 0.42f, metal = 0.05f, emissive = tmpEm)
        drawLit(sc.signKantor, tx.kantorSign, tx.flatNormal, nStr = 0f, rough = 0.42f, metal = 0.05f, emissive = tmpEm)
        drawLit(sc.signSatpam, tx.satpamSign, tx.flatNormal, nStr = 0f, rough = 0.42f, metal = 0.05f, emissive = tmpEm)
        drawLit(sc.signPanel, tx.panelSign, tx.flatNormal, nStr = 0f, rough = 0.42f, metal = 0.05f, emissive = tmpEm)
        drawLit(sc.signChemical, tx.chemicalSign, tx.flatNormal, nStr = 0f, rough = 0.42f, metal = 0.05f, emissive = tmpEm)

        // Street lamp bulbs (strong emissive triggers real HDR bloom!)
        val lampGlow = 0.35f + smoothstep(0.2f, 0.75f, nightK) * 2.4f
        tmpEm[0] = 1.0f * lampGlow; tmpEm[1] = 0.88f * lampGlow; tmpEm[2] = 0.58f * lampGlow
        drawLit(sc.lampBulbs, tx.white, tx.flatNormal, nStr = 0f, rough = 0.2f, metal = 0f, emissive = tmpEm)

        // UV Filter glowing panel
        val uvOn = isOn("UV1") || isOn("UV2")
        val uvPulse = if (uvOn) 1.35f + 0.5f * sin(elapsed * 4.5f) else 0.14f
        tmpEm[0] = 0.38f * uvPulse; tmpEm[1] = 0.32f * uvPulse; tmpEm[2] = 1.0f * uvPulse
        drawLit(sc.uvPanel, tx.white, tx.flatNormal, nStr = 0f, rough = 0.22f, metal = 0.1f, emissive = tmpEm)

        // Dynamic animated boom gate
        Matrix.setIdentityM(modelM, 0)
        Matrix.translateM(modelM, 0, sc.gatePivot.x, sc.gatePivot.y, sc.gatePivot.z)
        Matrix.rotateM(modelM, 0, gateLiftDeg, 0f, 0f, 1f)
        drawLit(sc.gateBoom, tx.white, tx.flatNormal, nStr = 0f, rough = 0.4f, metal = 0.35f, model = modelM)

        // Animated rotary screen drum
        setTransRot(3f, 1.72f, -38f, 0f, 1f, 0f, 0f)
        if (infOn) Matrix.rotateM(modelM, 0, elapsed * 58f, 1f, 0f, 0f)
        drawLit(sc.rotaryDrum, tx.steelPlate.albedo, tx.steelPlate.normal, nStr = 0.6f, rough = 0.32f, metal = 0.72f, model = modelM)

        // Clarifier rotating skimmer bridges
        setTransRot(7.5f, 3.74f, -38f, elapsed * 12f, 0f, 1f, 0f)
        drawLit(sc.clarifierArm1, tx.white, tx.flatNormal, nStr = 0f, rough = 0.40f, metal = 0.54f, model = modelM)
        setTransRot(7f, 3.74f, -26f, -elapsed * 10f, 0f, 1f, 0f)
        drawLit(sc.clarifierArm2, tx.white, tx.flatNormal, nStr = 0f, rough = 0.40f, metal = 0.54f, model = modelM)

        // Pumps: motor tint + spinning fan + HDR beacon lamp + Sumur LEDs
        sc.pumpHandles.forEach { h ->
            val st = pumpStates[h.key] ?: PumpState()
            val run = st.isActiveRun
            val trip = st.isActiveTrip
            val pulse = 0.5f + 0.5f * sin(elapsed * 7.5f)
            when {
                trip -> {
                    tmpRgb[0] = 0.94f; tmpRgb[1] = 0.20f; tmpRgb[2] = 0.22f
                    tmpEm[0] = 0.85f * (0.4f + 0.6f * pulse); tmpEm[1] = 0.04f; tmpEm[2] = 0.04f
                }
                run -> {
                    tmpRgb[0] = 0.14f; tmpRgb[1] = 0.72f; tmpRgb[2] = 0.38f
                    tmpEm[0] = 0.02f; tmpEm[1] = 0.28f; tmpEm[2] = 0.10f
                }
                st.known -> {
                    tmpRgb[0] = 0.48f; tmpRgb[1] = 0.54f; tmpRgb[2] = 0.62f
                    tmpEm[0] = 0f; tmpEm[1] = 0f; tmpEm[2] = 0f
                }
                else -> {
                    tmpRgb[0] = 0.58f; tmpRgb[1] = 0.64f; tmpRgb[2] = 0.72f
                    tmpEm[0] = 0f; tmpEm[1] = 0f; tmpEm[2] = 0f
                }
            }
            drawLit(h.motorMesh, tx.white, tx.flatNormal, nStr = 0f, rough = 0.30f, metal = 0.62f, tint = tmpRgb, emissive = tmpEm)

            val fm = h.fanMesh; val fp = h.fanPivot
            if (fm != null && fp != null) {
                Matrix.setIdentityM(modelM, 0)
                Matrix.translateM(modelM, 0, fp.x, fp.y, fp.z)
                if (run) Matrix.rotateM(modelM, 0, elapsed * 540f, 1f, 0f, 0f)
                drawLit(fm, tx.white, tx.flatNormal, nStr = 0f, rough = 0.32f, metal = 0.68f, model = modelM)
            }

            // HDR Beacon sphere
            Matrix.setIdentityM(modelM, 0)
            Matrix.translateM(modelM, 0, h.lampPos.x, h.lampPos.y, h.lampPos.z)
            Matrix.scaleM(modelM, 0, 0.145f, 0.145f, 0.145f)
            when {
                trip -> { tmpRgb[0] = 1f; tmpRgb[1] = 0.22f; tmpRgb[2] = 0.22f; tmpEm[0] = 2.2f * (0.35f + 0.65f * pulse); tmpEm[1] = 0.14f; tmpEm[2] = 0.14f }
                run -> { tmpRgb[0] = 0.2f; tmpRgb[1] = 1f; tmpRgb[2] = 0.48f; tmpEm[0] = 0.12f; tmpEm[1] = 1.65f; tmpEm[2] = 0.45f }
                else -> { tmpRgb[0] = 0.55f; tmpRgb[1] = 0.6f; tmpRgb[2] = 0.66f; tmpEm[0] = 0f; tmpEm[1] = 0f; tmpEm[2] = 0f }
            }
            drawLit(sc.unitSphere, tx.white, tx.flatNormal, nStr = 0f, rough = 0.2f, metal = 0f, tint = tmpRgb, emissive = tmpEm, model = modelM)

            h.ledGreenPos?.let { p ->
                Matrix.setIdentityM(modelM, 0)
                Matrix.translateM(modelM, 0, p.x, p.y, p.z)
                Matrix.scaleM(modelM, 0, 0.065f, 0.065f, 0.065f)
                val g = if (run) 1.85f else 0.08f
                tmpRgb[0] = 0.12f; tmpRgb[1] = if (run) 1f else 0.28f; tmpRgb[2] = 0.2f
                tmpEm[0] = 0f; tmpEm[1] = g; tmpEm[2] = g * 0.25f
                drawLit(sc.unitSphere, tx.white, tx.flatNormal, nStr = 0f, rough = 0.2f, metal = 0f, tint = tmpRgb, emissive = tmpEm, model = modelM)
            }
            h.ledRedPos?.let { p ->
                Matrix.setIdentityM(modelM, 0)
                Matrix.translateM(modelM, 0, p.x, p.y, p.z)
                Matrix.scaleM(modelM, 0, 0.065f, 0.065f, 0.065f)
                val r = if (trip) 2.0f * (0.35f + 0.65f * pulse) else 0.08f
                tmpRgb[0] = if (trip) 1f else 0.32f; tmpRgb[1] = 0.12f; tmpRgb[2] = 0.12f
                tmpEm[0] = r; tmpEm[1] = 0f; tmpEm[2] = 0f
                drawLit(sc.unitSphere, tx.white, tx.flatNormal, nStr = 0f, rough = 0.2f, metal = 0f, tint = tmpRgb, emissive = tmpEm, model = modelM)
            }
        }

        // PPLI Tank Truck + side decal + spinning wheels
        setTruckMatrix(truckPose)
        drawLit(sc.truckBody, tx.white, tx.flatNormal, nStr = 0f, rough = 0.26f, metal = 0.58f, model = modelM)
        drawLit(sc.truckDecal, tx.ppliSign, tx.flatNormal, nStr = 0f, rough = 0.36f, metal = 0.1f, model = modelM)
        listOf(
            Triple(1.58f, 0.40f, 0.76f), Triple(1.58f, 0.40f, -0.76f),
            Triple(-1.18f, 0.40f, 0.76f), Triple(-1.18f, 0.40f, -0.76f)
        ).forEach { (wx, wy, wz) ->
            setTruckMatrix(truckPose)
            Matrix.translateM(modelM, 0, wx, wy, wz)
            Matrix.rotateM(modelM, 0, -truckWheelRot, 0f, 0f, 1f)
            drawLit(sc.truckWheel, tx.white, tx.flatNormal, nStr = 0f, rough = 0.85f, metal = 0.12f, model = modelM)
        }

        // Dynamic GLSL Cloth Waving Indonesian Flag (Merah Putih)
        Matrix.setIdentityM(modelM, 0)
        Matrix.translateM(modelM, 0, -13.5f, 0f, -6f)
        Matrix.rotateM(modelM, 0, 12f + sin(elapsed * 0.6f) * 8f, 0f, 1f, 0f)
        drawLit(sc.flagRedMesh, tx.white, tx.flatNormal, nStr = 0f, rough = 0.82f, metal = 0f, model = modelM, cloth = 1f)
        drawLit(sc.flagWhiteMesh, tx.white, tx.flatNormal, nStr = 0f, rough = 0.82f, metal = 0f, model = modelM, cloth = 1f)

        // Birds soaring with flapping wings
        for (i in 0 until 6) {
            val ang = elapsed * (0.25f + i * 0.038f) + i * 1.15f
            val rx = 18f + i * 4.5f; val rz = 16f + i * 3.5f
            val bx = 2f + cos(ang) * rx; val bz = -14f + sin(ang) * rz
            val by = 14.5f + sin(elapsed * 1.5f + i) * 1.4f + i * 0.85f
            val yawDeg = atan2(cos(ang) * rz, -sin(ang) * rx) * -180f / PI.toFloat()
            val flap = sin(elapsed * 7.8f + i * 1.4f) * 28f

            Matrix.setIdentityM(modelM, 0)
            Matrix.translateM(modelM, 0, bx, by, bz)
            Matrix.rotateM(modelM, 0, yawDeg, 0f, 1f, 0f)
            drawLit(sc.birdBody, tx.white, tx.flatNormal, nStr = 0f, rough = 0.7f, metal = 0f, model = modelM)

            Matrix.setIdentityM(modelM, 0)
            Matrix.translateM(modelM, 0, bx, by, bz)
            Matrix.rotateM(modelM, 0, yawDeg, 0f, 1f, 0f)
            Matrix.rotateM(modelM, 0, flap, 1f, 0f, 0f)
            drawLit(sc.birdWingL, tx.white, tx.flatNormal, nStr = 0f, rough = 0.7f, metal = 0f, model = modelM)

            Matrix.setIdentityM(modelM, 0)
            Matrix.translateM(modelM, 0, bx, by, bz)
            Matrix.rotateM(modelM, 0, yawDeg, 0f, 1f, 0f)
            Matrix.rotateM(modelM, 0, -flap, 1f, 0f, 0f)
            drawLit(sc.birdWingR, tx.white, tx.flatNormal, nStr = 0f, rough = 0.7f, metal = 0f, model = modelM)
        }

        // Ducks & jumping fish in the river
        for (i in 0 until 3) {
            val dz = -22f + ((elapsed * 1.25f + i * 19f) % 52f)
            val dx = WtpSceneBuilder.riverCenterX(dz) + (i - 1) * 1.1f
            Matrix.setIdentityM(modelM, 0)
            Matrix.translateM(modelM, 0, dx, 0.09f + sin(elapsed * 2.5f + i * 2f) * 0.04f, dz)
            Matrix.rotateM(modelM, 0, -90f, 0f, 1f, 0f)
            drawLit(sc.duckMesh, tx.white, tx.flatNormal, nStr = 0f, rough = 0.7f, metal = 0f, model = modelM)
        }
        // Sculpted koi/carp/silver river fish swimming with real S-curve tail whip + graceful leaps!
        sc.fishList.forEachIndexed { idx, f ->
            val zRaw = f.baseZ + elapsed * f.speed * 1.45f
            val zPos = -38f + ((zRaw + 38f) % 68f + 68f) % 68f
            val meander = sin(elapsed * 0.75f + f.phase) * 0.55f
            val xPos = WtpSceneBuilder.riverCenterX(zPos) + f.offX * 0.62f + meander
            val headingYaw = if (f.speed > 0) -90f else 90f
            val driftYaw = cos(elapsed * 0.75f + f.phase) * 18f * (if (f.speed > 0) -1f else 1f)

            // Occasional playful parabolic leap out of water
            val cycle = (elapsed * 0.34f + f.phase) % 1f
            val isLeap = (idx % 3 == 0) && cycle > 0.76f
            val leapU = if (isLeap) (cycle - 0.76f) / 0.24f else 0f
            val yPos = if (isLeap) 0.02f + sin(leapU * PI.toFloat()) * 0.78f else 0.005f
            val pitchDeg = if (isLeap) cos(leapU * PI.toFloat()) * 42f else 0f

            val mesh = when (idx % 3) {
                0 -> sc.fishKoi
                1 -> sc.fishGold
                else -> sc.fishSilver
            }
            Matrix.setIdentityM(modelM, 0)
            Matrix.translateM(modelM, 0, xPos, yPos, zPos)
            Matrix.rotateM(modelM, 0, headingYaw + driftYaw, 0f, 1f, 0f)
            Matrix.rotateM(modelM, 0, pitchDeg, 0f, 0f, 1f)
            Matrix.scaleM(modelM, 0, f.scale, f.scale, f.scale)
            drawLit(mesh, tx.white, tx.flatNormal, nStr = 0f, rough = 0.20f, metal = 0.16f, cloth = 2f, model = modelM)
        }

        // Patrolling workers & active shift operator
        drawPatrolWorker(sc.workerBody, tx.white, tx.flatNormal, workerPathA, (elapsed * 0.045f) % 1f, 0f)
        drawPatrolWorker(sc.workerBody, tx.white, tx.flatNormal, workerPathB, (elapsed * 0.040f + 0.5f) % 1f, 2f)
        val opPos = computeOperatorPosition()
        val opMesh = if (activeArea == Area.WWT) sc.opBodyWwt else sc.opBodyUtl
        Matrix.setIdentityM(modelM, 0)
        Matrix.translateM(modelM, 0, opPos.x, opPos.y + abs(sin(elapsed * 4.8f)) * 0.06f, opPos.z)
        Matrix.rotateM(modelM, 0, opPos.yawDeg, 0f, 1f, 0f)
        drawLit(opMesh, tx.white, tx.flatNormal, nStr = 0f, rough = 0.72f, metal = 0f, model = modelM)

        if (!xrayPipes) {
            drawLit(sc.pipesWater, tx.steelPlate.albedo, tx.steelPlate.normal, nStr = 0.35f, rough = 0.28f, metal = 0.55f)
            drawLit(sc.pipesWaste, tx.steelPlate.albedo, tx.steelPlate.normal, nStr = 0.35f, rough = 0.36f, metal = 0.45f)
        }

        // ---------------- SKY DOME ----------------
        GLES30.glDepthFunc(GLES30.GL_LEQUAL)
        GLES30.glDepthMask(false)
        GLES30.glUseProgram(skyProg)
        GLES30.glUniformMatrix4fv(kViewProj, 1, false, viewProjM, 0)
        GLES30.glUniform3f(kCamPos, eyeX, eyeY, eyeZ)
        GLES30.glUniform3fv(kSunDir, 1, sunDir, 0)
        GLES30.glUniform3fv(kMoonDir, 1, moonDir, 0)
        GLES30.glUniform3fv(kZen, 1, zenCol, 0)
        GLES30.glUniform3fv(kHor, 1, horCol, 0)
        GLES30.glUniform3fv(kGnd, 1, gndCol, 0)
        GLES30.glUniform3fv(kCloud, 1, cloudCol, 0)
        GLES30.glUniform3fv(kSunCol, 1, sunCol, 0)
        GLES30.glUniform1f(kSunAmt, env.sunAmt)
        GLES30.glUniform1f(kMoonAmt, env.moonAmt)
        GLES30.glUniform1f(kStarsAmt, env.starsAmt)
        GLES30.glUniform1f(kGlowAmt, env.glowAmt)
        GLES30.glUniform1f(kExposure, env.exposure)
        GLES30.glUniform1f(kHdrMode, if (useHdr) 1f else 0f)
        GLES30.glUniform1f(kTime, elapsed)
        sc.skyDome.draw()
        GLES30.glDepthFunc(GLES30.GL_LESS)

        // ---------------- TRANSPARENT PASS (Animated Normal Water, Foam, Steam, Ghosts) ----------------
        GLES30.glEnable(GLES30.GL_BLEND)
        GLES30.glBlendFunc(GLES30.GL_SRC_ALPHA, GLES30.GL_ONE_MINUS_SRC_ALPHA)
        GLES30.glDepthMask(false)

        GLES30.glUseProgram(litProg)
        GLES30.glUniform2f(lUvOff, 0f, -elapsed * 0.28f)
        drawLit(sc.riverWater, tx.white, tx.waterNormal, nStr = 1.0f, rough = 0.08f, metal = 0.12f, alpha = 0.88f, isWater = 1f, uvOffsetSet = true)
        GLES30.glUniform2f(lUvOff, elapsed * 0.04f, -elapsed * 0.36f)
        drawLit(sc.riverFoam, tx.foam, tx.flatNormal, nStr = 0f, rough = 0.7f, metal = 0f, alpha = 0.65f, uvOffsetSet = true)
        GLES30.glUniform2f(lUvOff, elapsed * 0.06f, elapsed * 0.05f)
        drawLit(sc.basinWater, tx.white, tx.waterNormal, nStr = 0.8f, rough = 0.10f, metal = 0.10f, alpha = 0.84f, isWater = 1f, uvOffsetSet = true)
        // Dual-layer animated parabolic waterfall jet pouring from steel discharge pipe into river
        GLES30.glUniform2f(lUvOff, 0f, 0f)
        drawLit(sc.outfallCore, tx.streamFoam, tx.flatNormal, nStr = 0f, rough = 0.12f, metal = 0f, alpha = 0.86f, isWater = 2f)
        drawLit(sc.outfallFoam, tx.streamFoam, tx.flatNormal, nStr = 0f, rough = 0.35f, metal = 0f, alpha = 0.72f, isWater = 2f)

        // Churning white splash mound at waterfall impact point
        val spPulse = 1f + sin(elapsed * 7.8f) * 0.12f
        val spPulseZ = 1f + cos(elapsed * 6.2f) * 0.14f
        Matrix.setIdentityM(modelM, 0)
        Matrix.translateM(modelM, 0, sc.riverOutfallX, 0.08f, sc.riverOutfallZ)
        Matrix.scaleM(modelM, 0, spPulse, 0.88f + sin(elapsed * 9.1f) * 0.18f, spPulseZ)
        drawLit(sc.outfallSplash, tx.foam, tx.flatNormal, nStr = 0f, rough = 0.65f, metal = 0f, alpha = 0.88f, model = modelM)

        if (xrayPipes) {
            drawLit(sc.pipesWater, tx.white, tx.flatNormal, nStr = 0f, rough = 0.3f, metal = 0.3f, alpha = 0.32f)
            drawLit(sc.pipesWaste, tx.white, tx.flatNormal, nStr = 0f, rough = 0.3f, metal = 0.3f, alpha = 0.32f)
        }

        // Eerie translucent river spirits (3 ghosts drifting softly over the river at night, Fresnel rim-glow!)
        if (nightK > 0.52f) {
            val gFade = smoothstep(0.52f, 0.85f, nightK)
            val ghostZones = floatArrayOf(-9f, -19f, 7f)
            for (i in ghostZones.indices) {
                val ph = i * 2.15f
                val gz = ghostZones[i] + sin(elapsed * 0.25f + ph) * 2.4f
                val gx = WtpSceneBuilder.riverCenterX(gz) + sin(elapsed * 0.42f + ph) * 1.15f
                val gy = 0.18f + sin(elapsed * 1.65f + ph) * 0.16f
                val gScale = if (i == 0) 0.72f else 0.56f
                val faceYaw = atan2(eyeX - gx, eyeZ - gz) * 180f / PI.toFloat() * 0.35f + sin(elapsed * 0.5f + ph) * 22f
                val gAlpha = gFade * (0.62f + 0.18f * sin(elapsed * 2.2f + ph))

                Matrix.setIdentityM(modelM, 0)
                Matrix.translateM(modelM, 0, gx, gy, gz)
                Matrix.rotateM(modelM, 0, faceYaw, 0f, 1f, 0f)
                Matrix.scaleM(modelM, 0, gScale, gScale, gScale)
                drawLit(sc.ghostMesh, tx.white, tx.flatNormal, nStr = 0f, rough = 0.4f, metal = 0f, alpha = gAlpha, cloth = 3f, isGhost = 1f, model = modelM)

                // Dark sunken hollow eyes & mouth synced to shroud sway
                tmpRgb[0] = 0.04f; tmpRgb[1] = 0.05f; tmpRgb[2] = 0.08f
                drawLit(sc.ghostFaceMesh, tx.white, tx.flatNormal, nStr = 0f, rough = 0.9f, metal = 0f, tint = tmpRgb, alpha = gFade * 0.92f, cloth = 3f, model = modelM)
            }
        }

        // Camera-facing billboards: Indofood chimney steam + Waterfall spray mist + Flying water droplets
        GLES30.glUseProgram(unlitProg)
        GLES30.glUniformMatrix4fv(uViewProj, 1, false, viewProjM, 0)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
        GLES30.glUniform1i(uTex, 0)
        tmpRgb[0] = 0.92f * (0.45f + 0.55f * (1f - nightK))
        tmpRgb[1] = 0.94f * (0.45f + 0.55f * (1f - nightK))
        tmpRgb[2] = 0.98f * (0.50f + 0.50f * (1f - nightK))
        val billYawDeg = atan2(eyeX - sc.chimneyTop.x, eyeZ - sc.chimneyTop.z) * 180f / PI.toFloat()
        for (i in 0 until 8) {
            val ph = (elapsed * 0.22f + i / 8f) % 1f
            val sx = sc.chimneyTop.x + ph * 3.8f + sin(elapsed * 1.1f + i) * 0.35f
            val sy = sc.chimneyTop.y + ph * 6.5f
            val sz = sc.chimneyTop.z + ph * 1.4f
            val scale = 0.65f + ph * 2.4f
            val alpha = sin(ph * PI.toFloat()) * 0.42f
            Matrix.setIdentityM(modelM, 0)
            Matrix.translateM(modelM, 0, sx, sy, sz)
            Matrix.rotateM(modelM, 0, billYawDeg, 0f, 1f, 0f)
            Matrix.scaleM(modelM, 0, scale, scale, 1f)
            drawUnlit(sc.unitBillboard, tx.smokePuff, tmpRgb, alpha, modelM)
        }

        // Waterfall spray mist clouds rising around impact point
        val outYawDeg = atan2(eyeX - sc.riverOutfallX, eyeZ - sc.riverOutfallZ) * 180f / PI.toFloat()
        tmpRgb[0] = 0.90f; tmpRgb[1] = 0.96f; tmpRgb[2] = 1.0f
        for (i in 0 until 6) {
            val ph = (elapsed * 0.72f + i / 6f) % 1f
            val mx = sc.riverOutfallX + (sin(i * 2.4f + elapsed * 0.4f) * 0.48f) + ph * 0.25f
            val my = 0.16f + ph * 1.18f
            val mz = sc.riverOutfallZ + cos(i * 1.9f) * 0.52f + ph * 0.55f
            val mScale = 0.75f + ph * 1.35f
            val mAlpha = sin(ph * PI.toFloat()) * (0.48f - 0.18f * nightK)
            Matrix.setIdentityM(modelM, 0)
            Matrix.translateM(modelM, 0, mx, my, mz)
            Matrix.rotateM(modelM, 0, outYawDeg, 0f, 1f, 0f)
            Matrix.scaleM(modelM, 0, mScale, mScale * 0.85f, 1f)
            drawUnlit(sc.unitBillboard, tx.smokePuff, tmpRgb, mAlpha, modelM)
        }

        // Ballistic arcing water spray droplets bursting from waterfall splash
        tmpRgb[0] = 0.92f; tmpRgb[1] = 0.98f; tmpRgb[2] = 1.0f
        for (i in 0 until 14) {
            val spd = 1.15f + (i % 4) * 0.22f
            val ph = (elapsed * spd + i * 0.19f) % 1f
            val ang = (i * 2.399f) + sin(elapsed * 0.6f + i) * 0.2f
            val vx = cos(ang) * (0.65f + (i % 3) * 0.28f) + 0.35f
            val vz = sin(ang) * (0.78f + (i % 3) * 0.24f)
            val dx = sc.riverOutfallX + vx * ph
            val dz = sc.riverOutfallZ + vz * ph
            val dy = 0.08f + ph * (1.15f - ph * 1.32f)
            if (dy < 0.02f) continue
            val ds = (0.065f + (1f - ph) * 0.045f)
            Matrix.setIdentityM(modelM, 0)
            Matrix.translateM(modelM, 0, dx, dy, dz)
            Matrix.scaleM(modelM, 0, ds, ds * 1.35f, ds)
            drawUnlit(sc.unitSphere, tx.white, tmpRgb, (1f - ph) * 0.85f, modelM)
        }

        // ---------------- ADDITIVE HDR VFX PASS ----------------
        GLES30.glBlendFunc(GLES30.GL_SRC_ALPHA, GLES30.GL_ONE)

        if (nightK > 0.22f) {
            val k = smoothstep(0.22f, 0.8f, nightK)
            tmpRgb[0] = 1.0f; tmpRgb[1] = 0.84f; tmpRgb[2] = 0.54f
            sc.lampPositions.forEach { lp ->
                val lx = lp.x + 0.62f
                val ly = 4.66f
                // Soft warm light pool on asphalt/ground
                Matrix.setIdentityM(modelM, 0)
                Matrix.translateM(modelM, 0, lx, 0.08f, lp.z)
                Matrix.scaleM(modelM, 0, 9.2f, 1f, 9.2f)
                drawUnlit(sc.unitQuad, tx.glowRadial, tmpRgb, 0.36f * k, modelM)

                // Smooth camera-facing radial halo billboard (eliminates harsh yellow saucer edges!)
                val lYaw = atan2(eyeX - lx, eyeZ - lp.z) * 180f / PI.toFloat()
                Matrix.setIdentityM(modelM, 0)
                Matrix.translateM(modelM, 0, lx, ly, lp.z)
                Matrix.rotateM(modelM, 0, lYaw, 0f, 1f, 0f)
                Matrix.scaleM(modelM, 0, 2.35f, 2.35f, 1f)
                drawUnlit(sc.unitBillboard, tx.glowRadial, tmpRgb, 0.48f * k, modelM)
            }
            // PPLI Truck warm headlight ground beam ahead of truck cab
            val radYaw = truckPose.yawDeg * PI.toFloat() / 180f
            val fwdX = cos(radYaw)
            val fwdZ = -sin(radYaw)
            tmpRgb[0] = 1.0f; tmpRgb[1] = 0.94f; tmpRgb[2] = 0.72f
            Matrix.setIdentityM(modelM, 0)
            Matrix.translateM(modelM, 0, truckPose.x + fwdX * 5.2f, 0.09f, truckPose.z + fwdZ * 5.2f)
            Matrix.scaleM(modelM, 0, 6.2f, 1f, 6.2f)
            drawUnlit(sc.unitQuad, tx.glowRadial, tmpRgb, 0.52f * k, modelM)
        }

        // Aeration bubbles & outfall ripples drifting smoothly downstream
        tmpRgb[0] = 0.78f; tmpRgb[1] = 0.94f; tmpRgb[2] = 1.0f
        sc.aerationBubbles.forEachIndexed { idx, b ->
            val ph = (elapsed * 1.1f + idx * 0.27f) % 1f
            val r = 0.14f + ph * 0.42f
            Matrix.setIdentityM(modelM, 0)
            Matrix.translateM(modelM, 0, b.x, b.y, b.z)
            Matrix.scaleM(modelM, 0, r, 1f, r)
            drawUnlit(sc.unitRing, tx.white, tmpRgb, (1f - ph) * 0.48f, modelM)
        }
        for (i in 0 until 4) {
            val ph = (elapsed * 0.58f + i * 0.25f) % 1f
            val scR = 0.85f + ph * 4.8f
            val driftZ = ph * 1.65f
            Matrix.setIdentityM(modelM, 0)
            Matrix.translateM(modelM, 0, sc.riverOutfallX + ph * 0.25f, 0.10f, sc.riverOutfallZ + driftZ)
            Matrix.scaleM(modelM, 0, scR, 1f, scR * 1.12f)
            drawUnlit(sc.unitRing, tx.white, tmpRgb, (1f - ph) * 0.58f, modelM)
        }
        // Subtle water surface splash ring whenever a leaping fish re-enters
        sc.fishList.forEachIndexed { idx, f ->
            if (idx % 3 != 0) return@forEachIndexed
            val cycle = (elapsed * 0.34f + f.phase) % 1f
            if (cycle < 0.76f) {
                val rp = (cycle / 0.32f).coerceIn(0f, 1f)
                if (rp < 1f) {
                    val zRaw = f.baseZ + elapsed * f.speed * 1.45f
                    val zPos = -38f + ((zRaw + 38f) % 68f + 68f) % 68f
                    val xPos = WtpSceneBuilder.riverCenterX(zPos) + f.offX * 0.62f
                    Matrix.setIdentityM(modelM, 0)
                    Matrix.translateM(modelM, 0, xPos, 0.09f, zPos)
                    Matrix.scaleM(modelM, 0, 0.35f + rp * 1.65f, 1f, 0.35f + rp * 1.65f)
                    drawUnlit(sc.unitRing, tx.white, tmpRgb, (1f - rp) * 0.55f, modelM)
                }
            }
        }

        // Active pipe flow cores + sleek elongated directional water pulses
        val coreAlpha = 0.34f + 0.20f * sin(elapsed * 4.8f)
        sc.flows.forEachIndexed { idx, fl ->
            if (!fl.activeFn()) return@forEachIndexed
            tmpRgb[0] = 0.22f; tmpRgb[1] = 0.84f; tmpRgb[2] = 1.0f
            Matrix.setIdentityM(modelM, 0)
            drawUnlit(fl.coreMesh, tx.white, tmpRgb, coreAlpha, modelM)
            val pulseCount = max(1, (fl.totalLen / 3.2f).toInt())
            tmpRgb[0] = 0.72f; tmpRgb[1] = 0.96f; tmpRgb[2] = 1.0f
            for (b in 0 until pulseCount) {
                val u = (elapsed * 0.44f + b.toFloat() / pulseCount + idx * 0.13f) % 1f
                val p = sampleFlowPoint(fl, u)
                val p2 = sampleFlowPoint(fl, (u + 0.02f).coerceAtMost(1f))
                val dx = p2.x - p.x; val dy = p2.y - p.y; val dz = p2.z - p.z
                val yaw = atan2(-dz, dx) * 180f / PI.toFloat()
                val horiz = hypot(dx, dz).coerceAtLeast(0.001f)
                val pitch = atan2(dy, horiz) * 180f / PI.toFloat()
                Matrix.setIdentityM(modelM, 0)
                Matrix.translateM(modelM, 0, p.x, p.y, p.z)
                Matrix.rotateM(modelM, 0, yaw, 0f, 1f, 0f)
                Matrix.rotateM(modelM, 0, pitch, 0f, 0f, 1f)
                Matrix.scaleM(modelM, 0, 0.46f, 0.11f, 0.11f)
                drawUnlit(sc.unitSphere, tx.white, tmpRgb, 0.88f, modelM)
            }
        }

        selectedPumpKey?.let { key ->
            sc.pumpHandles.firstOrNull { it.key == key }?.let { h ->
                val s = 0.92f + 0.16f * sin(elapsed * 5.2f)
                tmpRgb[0] = 1.0f; tmpRgb[1] = 0.78f; tmpRgb[2] = 0.12f
                Matrix.setIdentityM(modelM, 0)
                Matrix.translateM(modelM, 0, h.focus.x, 0.14f, h.focus.z)
                Matrix.scaleM(modelM, 0, s, 1f, s)
                drawUnlit(sc.selRingMesh, tx.white, tmpRgb, 0.88f, modelM)
            }
        }

        selectedZoneId?.let { zid ->
            PlantZones3D.forArea(activeArea).firstOrNull { it.id == zid }?.let { z ->
                val col = colorHex(z.colorRgb)
                Matrix.setIdentityM(modelM, 0)
                Matrix.translateM(modelM, 0, z.cx, 0.15f, z.cz)
                Matrix.scaleM(modelM, 0, z.w + 0.6f, 1f, z.d + 0.6f)
                drawUnlit(sc.unitQuad, tx.white, col, 0.20f + 0.08f * sin(elapsed * 4f), modelM)
            }
        }

        GLES30.glDisable(GLES30.GL_BLEND)
        GLES30.glDepthMask(true)

        // ---------------- PASS 3: MSAA RESOLVE + HDR BLOOM + ACES COMPOSITE ----------------
        if (useHdr) {
            // Resolve 4x MSAA renderbuffer -> single-sample HDR texture
            GLES30.glBindFramebuffer(GLES30.GL_READ_FRAMEBUFFER, msaaFbo)
            GLES30.glBindFramebuffer(GLES30.GL_DRAW_FRAMEBUFFER, resolveFbo)
            GLES30.glBlitFramebuffer(0, 0, viewW, viewH, 0, 0, viewW, viewH, GLES30.GL_COLOR_BUFFER_BIT, GLES30.GL_NEAREST)

            GLES30.glDisable(GLES30.GL_DEPTH_TEST)
            GLES30.glBindVertexArray(quadVao)

            // 1. Bright-pass extract into bloomFbo[0]
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, bloomFbo[0])
            GLES30.glViewport(0, 0, bloomW, bloomH)
            GLES30.glUseProgram(brightProg)
            GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, resolveTex)
            GLES30.glUniform1i(bScene, 0)
            GLES30.glUniform1f(bThresh, 1.05f - nightK * 0.22f)
            GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)

            // 2. Separable Gaussian blur ping-pong (2 smooth passes)
            GLES30.glUseProgram(blurProg)
            GLES30.glUniform1i(gInput, 0)
            val dx = 1f / bloomW
            val dy = 1f / bloomH
            repeat(2) {
                GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, bloomFbo[1])
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, bloomTex[0])
                GLES30.glUniform2f(gDir, dx * 1.4f, 0f)
                GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)

                GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, bloomFbo[0])
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, bloomTex[1])
                GLES30.glUniform2f(gDir, 0f, dy * 1.4f)
                GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)
            }

            // 3. Final ACES composite + vignette to screen
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)
            GLES30.glViewport(0, 0, viewW, viewH)
            GLES30.glUseProgram(compProg)
            GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, resolveTex)
            GLES30.glUniform1i(cScene, 0)
            GLES30.glActiveTexture(GLES30.GL_TEXTURE1)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, bloomTex[0])
            GLES30.glUniform1i(cBloom, 1)
            GLES30.glUniform1f(cBloomStr, if (qualityMode == QualityMode.ULTRA) 0.44f else 0.30f)
            GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)

            GLES30.glBindVertexArray(0)
            GLES30.glEnable(GLES30.GL_DEPTH_TEST)
            GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
        }

        if (!firstFrameNotified) {
            firstFrameNotified = true
            onFirstFrameReady()
        }

        // ---------------- PROJECT SCREEN-SPACE LABELS ----------------
        val vpSig = camAz + camPol + camR + camTx + camTz + (if (showLabels) 100f else 0f)
        if (nowSys - lastLabelPushMs > 55L || abs(vpSig - lastVpPushSig) > 0.002f) {
            lastLabelPushMs = nowSys
            lastVpPushSig = vpSig
            pushLabels(sc, opPos)
        }
    }

    private fun pushLabels(sc: WtpScene, opPos: WorkerPose) {
        if (!showLabels) {
            onLabelsUpdated(emptyList())
            return
        }
        val list = ArrayList<ScreenLabel>(28)
        selectedPumpKey?.let { key ->
            val h = sc.pumpHandles.firstOrNull { it.key == key }
            if (h != null) {
                project(h.focus.x, h.focus.y + 1.85f, h.focus.z)?.let { (sx, sy) ->
                    val st = pumpStates[key] ?: PumpState()
                    val statusText = when {
                        !st.known -> "OFFLINE"
                        st.isActiveTrip -> "TRIP"
                        st.isActiveRun -> "RUN"
                        else -> "STOP"
                    }
                    val bg = when {
                        st.isActiveTrip -> 0xE6DC2626
                        st.isActiveRun -> 0xE615803D
                        else -> 0xE6475569
                    }
                    list.add(ScreenLabel("sel_$key", key, statusText, sx, sy, bg, 0xFFFFFFFF, ScreenLabelKind.SELECTED_PUMP, 100, pumpKey = key))
                }
            }
        }
        project(opPos.x, opPos.y + 2.35f, opPos.z)?.let { (sx, sy) ->
            list.add(ScreenLabel("op_active", dutyName, "", sx, sy, dutyColorHex, 0xFFFFFFFF, ScreenLabelKind.OPERATOR, 90))
        }
        val areaKeys = if (activeArea == Area.WWT) {
            setOf("INF1", "INF2", "PIT1", "PIT2", "SEC1", "SEC2")
        } else {
            setOf("SUM1", "SUM2", "SUM3", "SUM4", "DIS1", "DIS2", "UV1", "UV2")
        }
        sc.pumpHandles.forEach { h ->
            if (h.key !in areaKeys || h.key == selectedPumpKey) return@forEach
            val st = pumpStates[h.key] ?: PumpState()
            project(h.focus.x, h.focus.y + 1.35f, h.focus.z)?.let { (sx, sy) ->
                val dot = when {
                    st.isActiveTrip -> 0xFFEF4444
                    st.isActiveRun -> 0xFF22C55E
                    else -> 0xFF94A3B8
                }
                list.add(ScreenLabel("p_${h.key}", h.key, "", sx, sy, if (st.isActiveTrip) 0xE6B91C1C else 0xD90F172A, 0xFFFFFFFF, ScreenLabelKind.PUMP, if (st.isActiveTrip) 88 else 70, pumpKey = h.key, dotArgb = dot))
            }
        }
        sc.labelAnchors.forEach { la ->
            if (la.areaOnly != null && la.areaOnly != activeArea) return@forEach
            project(la.pos.x, la.pos.y, la.pos.z)?.let { (sx, sy) ->
                list.add(ScreenLabel(la.id, la.text, "", sx, sy, (0xD9000000L or (la.bgHex.toLong() and 0xFFFFFFL)), (0xFF000000L or (la.fgHex.toLong() and 0xFFFFFFL)), ScreenLabelKind.FACILITY, if (la.id == "l_river" || la.id == "l_indofood") 55 else 45))
            }
        }
        onLabelsUpdated(list)
    }

    private fun project(wx: Float, wy: Float, wz: Float): Pair<Float, Float>? {
        tmpVec[0] = wx; tmpVec[1] = wy; tmpVec[2] = wz; tmpVec[3] = 1f
        Matrix.multiplyMV(outVec, 0, viewProjM, 0, tmpVec, 0)
        val w = outVec[3]
        if (w <= 0.1f) return null
        val ndcX = outVec[0] / w
        val ndcY = outVec[1] / w
        if (ndcX < -1.05f || ndcX > 1.05f || ndcY < -1.05f || ndcY > 1.05f) return null
        return ((ndcX * 0.5f + 0.5f) * viewW) to ((1f - (ndcY * 0.5f + 0.5f)) * viewH)
    }

    private fun isOn(key: String): Boolean = pumpStates[key]?.isActiveRun == true

    private fun drawShadowId(mesh: GlMesh) {
        Matrix.setIdentityM(modelM, 0)
        GLES30.glUniformMatrix4fv(sModel, 1, false, modelM, 0)
        mesh.draw()
    }

    private fun drawShadowM(mesh: GlMesh) {
        GLES30.glUniformMatrix4fv(sModel, 1, false, modelM, 0)
        mesh.draw()
    }

    private fun drawLit(
        mesh: GlMesh,
        texId: Int,
        normalId: Int,
        nStr: Float,
        rough: Float,
        metal: Float,
        tint: FloatArray = whiteRgb,
        emissive: FloatArray = blackRgb,
        alpha: Float = 1f,
        alphaCut: Float = 0f,
        wind: Float = 0f,
        cloth: Float = 0f,
        macro: Float = 0f,
        isWater: Float = 0f,
        isGhost: Float = 0f,
        subsurf: Float = 0f,
        ao: Float = 0f,
        model: FloatArray? = null,
        uvOffsetSet: Boolean = false
    ) {
        if (model == null) {
            Matrix.setIdentityM(modelM, 0)
            GLES30.glUniformMatrix4fv(lModel, 1, false, modelM, 0)
        } else {
            GLES30.glUniformMatrix4fv(lModel, 1, false, model, 0)
        }
        if (!uvOffsetSet) GLES30.glUniform2f(lUvOff, 0f, 0f)
        GLES30.glUniform1f(lWind, wind)
        GLES30.glUniform1f(lCloth, cloth)
        GLES30.glUniform1f(lNormalStr, nStr)
        GLES30.glUniform1f(lRough, rough)
        GLES30.glUniform1f(lMetal, metal)
        GLES30.glUniform1f(lMacro, macro)
        GLES30.glUniform1f(lWater, isWater)
        GLES30.glUniform1f(lIsGhost, isGhost)
        GLES30.glUniform1f(lSubsurf, subsurf)
        GLES30.glUniform1f(lContactAO, ao)
        GLES30.glUniform3fv(lTint, 1, tint, 0)
        GLES30.glUniform3fv(lEmissive, 1, emissive, 0)
        GLES30.glUniform1f(lAlpha, alpha)
        GLES30.glUniform1f(lAlphaCut, alphaCut)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texId)
        GLES30.glActiveTexture(GLES30.GL_TEXTURE1)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, normalId)
        mesh.draw()
    }

    private fun drawUnlit(mesh: GlMesh, texId: Int, tint: FloatArray, alpha: Float, model: FloatArray) {
        GLES30.glUniformMatrix4fv(uModel, 1, false, model, 0)
        GLES30.glUniform3fv(uTint, 1, tint, 0)
        GLES30.glUniform1f(uAlpha, alpha)
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texId)
        mesh.draw()
    }

    private fun setTransRot(x: Float, y: Float, z: Float, deg: Float, rx: Float, ry: Float, rz: Float) {
        Matrix.setIdentityM(modelM, 0)
        Matrix.translateM(modelM, 0, x, y, z)
        if (deg != 0f) Matrix.rotateM(modelM, 0, deg, rx, ry, rz)
    }

    private fun setTruckMatrix(pose: WorkerPose) {
        Matrix.setIdentityM(modelM, 0)
        Matrix.translateM(modelM, 0, pose.x, pose.y, pose.z)
        Matrix.rotateM(modelM, 0, pose.yawDeg, 0f, 1f, 0f)
    }

    private fun drawPatrolWorker(mesh: GlMesh, texId: Int, normalId: Int, path: List<Vec3f>, u: Float, phase: Float) {
        val pose = sampleLoop(path, u)
        Matrix.setIdentityM(modelM, 0)
        Matrix.translateM(modelM, 0, pose.x, pose.y + abs(sin(elapsed * 5.2f + phase)) * 0.07f, pose.z)
        Matrix.rotateM(modelM, 0, pose.yawDeg, 0f, 1f, 0f)
        drawLit(mesh, texId, normalId, nStr = 0f, rough = 0.72f, metal = 0f, model = modelM)
    }

    private data class WorkerPose(val x: Float, val y: Float, val z: Float, val yawDeg: Float)

    private fun sampleLoop(pts: List<Vec3f>, u: Float): WorkerPose {
        val n = pts.size
        val scaled = ((u % 1f) + 1f) % 1f * n
        val idx = scaled.toInt() % n
        val next = (idx + 1) % n
        val f = scaled - scaled.toInt()
        val a = pts[idx]; val b = pts[next]
        return WorkerPose(
            a.x + (b.x - a.x) * f,
            a.y + (b.y - a.y) * f,
            a.z + (b.z - a.z) * f,
            atan2(-(b.z - a.z), b.x - a.x) * 180f / PI.toFloat()
        )
    }

    private fun computeOperatorPosition(): WorkerPose {
        val path = if (activeArea == Area.WWT) {
            listOf(Vec3f(-6f, 0.02f, -33.5f), Vec3f(14f, 0.02f, -33.5f), Vec3f(14f, 0.02f, -21f), Vec3f(-6f, 0.02f, -21f))
        } else {
            listOf(Vec3f(-11f, 0.02f, 1.5f), Vec3f(15f, 0.02f, 1.5f), Vec3f(15f, 0.02f, 13.5f), Vec3f(-11f, 0.02f, 13.5f))
        }
        return sampleLoop(path, (elapsed * 0.036f) % 1f)
    }

    private fun sampleFlowPoint(fl: FlowSegment, u: Float): Vec3f {
        val dist = u.coerceIn(0f, 1f) * fl.totalLen
        for (i in 0 until fl.pts.size - 1) {
            val d0 = fl.cumLen[i]; val d1 = fl.cumLen[i + 1]
            if (dist <= d1 || i == fl.pts.size - 2) {
                val f = ((dist - d0) / max(0.0001f, d1 - d0)).coerceIn(0f, 1f)
                return Vec3f.lerp(fl.pts[i], fl.pts[i + 1], f)
            }
        }
        return fl.pts.last()
    }

    private fun resolveHour(): Float = when (todMode) {
        TodMode.PAGI -> 8.5f
        TodMode.SIANG -> 13.0f
        TodMode.SORE -> 17.4f
        TodMode.MALAM -> 21.5f
        TodMode.AUTO -> {
            val cal = Calendar.getInstance().apply { timeInMillis = nowMillis }
            cal.get(Calendar.HOUR_OF_DAY) + cal.get(Calendar.MINUTE) / 60f + cal.get(Calendar.SECOND) / 3600f
        }
    }

    private data class EnvParams(
        val label: String,
        val nightK: Float,
        val lightInt: Float,
        val hemiInt: Float,
        val exposure: Float,
        val sunAmt: Float,
        val moonAmt: Float,
        val starsAmt: Float,
        val glowAmt: Float
    )

    private fun computeEnvironment(h: Float): EnvParams {
        val t = ((h % 24f) + 24f) % 24f
        val nightK = when {
            t < 5.0f || t >= 19.2f -> 1f
            t < 6.4f -> 1f - smoothstep(5.0f, 6.4f, t)
            t > 17.3f -> smoothstep(17.3f, 19.2f, t)
            else -> 0f
        }
        val dawnK = if (t in 5.0f..7.8f) 1f - abs(t - 6.2f) / 1.8f else 0f
        val duskK = if (t in 16.4f..19.0f) 1f - abs(t - 17.6f) / 1.4f else 0f
        val goldenK = max(0f, max(dawnK, duskK)).coerceIn(0f, 1f)
        val dayK = (1f - nightK).coerceIn(0f, 1f)

        val label = when {
            t < 5.4f || t >= 18.42f -> "Malam"
            t < 10.5f -> "Pagi"
            t < 15.5f -> "Siang"
            else -> "Sore"
        }

        val sunAngle = ((t - 6f) / 12f) * PI.toFloat()
        sunDir[0] = -cos(sunAngle) * 0.85f
        sunDir[1] = sunDirY(sin(sunAngle))
        sunDir[2] = 0.42f
        norm3(sunDir)

        val moonAngle = ((t - 18f) / 12f) * PI.toFloat()
        moonDir[0] = -cos(moonAngle) * 0.72f
        moonDir[1] = max(0.30f, sin(moonAngle))
        moonDir[2] = -0.38f
        norm3(moonDir)

        if (nightK < 0.55f) {
            lightDir[0] = sunDir[0]; lightDir[1] = max(0.28f, sunDir[1]); lightDir[2] = sunDir[2]
        } else {
            lightDir[0] = moonDir[0]; lightDir[1] = max(0.38f, moonDir[1]); lightDir[2] = moonDir[2]
        }
        norm3(lightDir)

        mix3(zenCol, 0x0A1530, 0x266BC4, dayK)
        blend3Hex(zenCol, 0x4E4A84, goldenK * 0.56f)

        mix3(horCol, 0x162442, 0xBBD7F2, dayK)
        blend3Hex(horCol, 0xF59F62, goldenK * 0.72f)

        mix3(gndCol, 0x0B1018, 0x4C5C48, dayK)
        mix3(cloudCol, 0x243350, 0xF8FAFE, dayK)
        blend3Hex(cloudCol, 0xFFD0A0, goldenK * 0.65f)

        mix3(fogCol, 0x142038, 0xBBD6EE, dayK)
        blend3Hex(fogCol, 0xEBA072, goldenK * 0.55f)

        mix3(sunCol, 0xFFD0A0, 0xFFF8E6, dayK)
        blend3Hex(sunCol, 0xFF9C52, goldenK * 0.74f)

        mix3(sunGlowCol, 0x526EA0, 0xFFE6C0, dayK)
        blend3Hex(sunGlowCol, 0xFFAA60, goldenK * 0.8f)

        mix3(lightCol, 0x8BA8E0, 0xFFF5DE, dayK)
        blend3Hex(lightCol, 0xFFB072, goldenK * 0.68f)

        mix3(hemiSkyCol, 0x3C568C, 0xAAD6FF, dayK)
        mix3(hemiGndCol, 0x202A34, 0x62704E, dayK)

        return EnvParams(
            label = label,
            nightK = nightK,
            lightInt = 0.72f + dayK * 2.15f - goldenK * 0.18f,
            hemiInt = 0.52f + dayK * 0.44f,
            exposure = 1.06f + nightK * 0.24f,
            sunAmt = smoothstep(-0.08f, 0.22f, sunDir[1]),
            moonAmt = smoothstep(0.18f, 0.7f, nightK),
            starsAmt = smoothstep(0.32f, 0.9f, nightK),
            glowAmt = 0.35f + goldenK * 0.75f
        )
    }

    private fun sunDirY(s: Float): Float = s.coerceAtLeast(-0.3f)

    private fun mix3(out: FloatArray, aHex: Int, bHex: Int, t: Float) {
        val k = t.coerceIn(0f, 1f)
        val ar = ((aHex shr 16) and 0xFF) / 255f; val ag = ((aHex shr 8) and 0xFF) / 255f; val ab = (aHex and 0xFF) / 255f
        val br = ((bHex shr 16) and 0xFF) / 255f; val bg = ((bHex shr 8) and 0xFF) / 255f; val bb = (bHex and 0xFF) / 255f
        out[0] = ar + (br - ar) * k; out[1] = ag + (bg - ag) * k; out[2] = ab + (bb - ab) * k
    }

    private fun blend3Hex(out: FloatArray, hex: Int, t: Float) {
        val k = t.coerceIn(0f, 1f)
        val r = ((hex shr 16) and 0xFF) / 255f; val g = ((hex shr 8) and 0xFF) / 255f; val b = (hex and 0xFF) / 255f
        out[0] = out[0] + (r - out[0]) * k; out[1] = out[1] + (g - out[1]) * k; out[2] = out[2] + (b - out[2]) * k
    }

    private fun norm3(v: FloatArray) {
        val l = kotlin.math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
        if (l > 1e-6f) { v[0] /= l; v[1] /= l; v[2] /= l }
    }

    companion object {
        fun presetsFor(area: Area): List<CameraPreset3D> {
            val zOff = if (area == Area.WWT) -32f else 3f
            val rDef = if (area == Area.WWT) 52f else 39f
            return listOf(
                CameraPreset3D("miring", "Miring", Vec3f(0f, 1.6f, zOff), rDef, 0.50f, 0.96f),
                CameraPreset3D("penuh", "Penuh", Vec3f(0f, 1.2f, -6f), 96f, 0.36f, 0.94f),
                CameraPreset3D("atas", "Atas", Vec3f(2f, 0.5f, zOff), rDef * 1.18f, 0.04f, 0.22f),
                CameraPreset3D("dekat", "Dekat", Vec3f(if (area == Area.WWT) -8f else 4f, 1.8f, zOff), 24f, 0.48f, 1.05f),
                CameraPreset3D("sungai", "Sungai", Vec3f(28f, 1.2f, -14f), 36f, -0.78f, 1.06f)
            )
        }
    }
}
