package com.wtpmonitor.app.gl

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.Typeface
import android.opengl.GLES30
import android.opengl.GLUtils
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

data class PbrMaterialTex(
    val albedo: Int,
    val normal: Int
)

/**
 * Generates high-resolution procedural PBR texture sets (albedo + Sobel tangent-space normal maps)
 * with trilinear mipmaps and hardware anisotropic filtering so surfaces have real micro-relief,
 * joints, weld seams, grain, and shimmering water ripples like a real 3D game.
 */
object GlTextures {

    private const val GL_TEXTURE_MAX_ANISOTROPY_EXT = 0x84FE
    private const val GL_MAX_TEXTURE_MAX_ANISOTROPY_EXT = 0x84FF

    class TextureSet(
        val white: Int,
        val flatNormal: Int,
        val grass: PbrMaterialTex,
        val concrete: PbrMaterialTex,
        val asphalt: PbrMaterialTex,
        val wallCorrugated: PbrMaterialTex,
        val roofStandingSeam: PbrMaterialTex,
        val steelPlate: PbrMaterialTex,
        val plaster: PbrMaterialTex,
        val mud: PbrMaterialTex,
        val bark: PbrMaterialTex,
        val woodPlank: PbrMaterialTex,
        val leafCluster: Int,
        val pineBough: Int,
        val palmFrond: Int,
        val streamFoam: Int,
        val waterNormal: Int,
        val windowFacade: Int,
        val foam: Int,
        val glowRadial: Int,
        val ppliSign: Int,
        val indofoodSign: Int,
        val kantorSign: Int,
        val satpamSign: Int,
        val panelSign: Int,
        val chemicalSign: Int,
        val smokePuff: Int
    ) {
        fun dispose() {
            val arr = intArrayOf(
                white, flatNormal,
                grass.albedo, grass.normal,
                concrete.albedo, concrete.normal,
                asphalt.albedo, asphalt.normal,
                wallCorrugated.albedo, wallCorrugated.normal,
                roofStandingSeam.albedo, roofStandingSeam.normal,
                steelPlate.albedo, steelPlate.normal,
                plaster.albedo, plaster.normal,
                mud.albedo, mud.normal,
                bark.albedo, bark.normal,
                woodPlank.albedo, woodPlank.normal,
                leafCluster, pineBough, palmFrond, streamFoam,
                waterNormal, windowFacade, foam, glowRadial,
                ppliSign, indofoodSign, kantorSign, satpamSign, panelSign, chemicalSign, smokePuff
            )
            GLES30.glDeleteTextures(arr.size, arr, 0)
        }
    }

    private var maxAniso = 1f

    fun createAll(highRes: Boolean = true): TextureSet {
        maxAniso = queryMaxAnisotropy()
        val big = if (highRes) 1024 else 512
        val med = if (highRes) 512 else 256

        return TextureSet(
            white = uploadSolid(Color.WHITE),
            flatNormal = uploadSolid(Color.rgb(128, 128, 255)),
            grass = genGrassPbr(big),
            concrete = genConcretePbr(big),
            asphalt = genAsphaltPbr(big),
            wallCorrugated = genCorrugatedWallPbr(med),
            roofStandingSeam = genStandingSeamRoofPbr(med),
            steelPlate = genSteelTankPlatePbr(med),
            plaster = genPlasterPbr(med),
            mud = genMudPebblePbr(med),
            bark = genBarkPbr(med),
            woodPlank = genWoodPlankPbr(med),
            leafCluster = uploadBitmap(genLeafCluster(med), repeat = false),
            pineBough = uploadBitmap(genPineBough(med), repeat = false),
            palmFrond = uploadBitmap(genPalmFrond(med), repeat = false),
            streamFoam = uploadBitmap(genStreamFoam(med), repeat = true),
            waterNormal = genWaterNormal(med),
            windowFacade = uploadBitmap(genWindowFacade(med), repeat = false),
            foam = uploadBitmap(genFoam(med), repeat = true),
            glowRadial = uploadBitmap(genRadialGlow(256), repeat = false),
            ppliSign = uploadBitmap(genPpliDecal(512, 160), repeat = false),
            indofoodSign = uploadBitmap(genSignBoard(1024, 180, Color.rgb(11, 58, 130), Color.rgb(214, 34, 42), "PT INDOFOOD FORTUNA MAKMUR", "WATER & WASTEWATER FACILITY"), repeat = false),
            kantorSign = uploadBitmap(genSignBoard(768, 140, Color.rgb(15, 42, 77), Color.rgb(47, 134, 238), "KANTOR OPERASIONAL", "UTILITY & WWT MONITORING"), repeat = false),
            satpamSign = uploadBitmap(genSignBoard(512, 128, Color.rgb(15, 23, 42), Color.rgb(232, 178, 28), "POS SATPAM", "CHECK POINT MASUK"), repeat = false),
            panelSign = uploadBitmap(genSignBoard(512, 128, Color.rgb(232, 178, 28), Color.rgb(20, 22, 26), "RUANG PANEL LISTRIK", "AWAS TEGANGAN TINGGI", darkText = true), repeat = false),
            chemicalSign = uploadBitmap(genSignBoard(512, 128, Color.rgb(16, 118, 92), Color.rgb(245, 198, 42), "GUDANG CHEMICAL B3", "GUNAKAN APD LENGKAP"), repeat = false),
            smokePuff = uploadBitmap(genSmokePuff(128), repeat = false)
        )
    }

    private fun queryMaxAnisotropy(): Float {
        val ext = GLES30.glGetString(GLES30.GL_EXTENSIONS) ?: return 1f
        if (!ext.contains("GL_EXT_texture_filter_anisotropic")) return 1f
        val buf = FloatArray(1)
        GLES30.glGetFloatv(GL_MAX_TEXTURE_MAX_ANISOTROPY_EXT, buf, 0)
        return buf[0].coerceIn(1f, 8f)
    }

    private fun uploadSolid(color: Int): Int {
        val bmp = Bitmap.createBitmap(2, 2, Bitmap.Config.ARGB_8888)
        bmp.eraseColor(color)
        return uploadBitmap(bmp, repeat = true)
    }

    private fun uploadBitmap(bmp: Bitmap, repeat: Boolean): Int {
        val tex = IntArray(1)
        GLES30.glGenTextures(1, tex, 0)
        val id = tex[0]
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, id)
        val wrap = if (repeat) GLES30.GL_REPEAT else GLES30.GL_CLAMP_TO_EDGE
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, wrap)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, wrap)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR_MIPMAP_LINEAR)
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
        if (maxAniso > 1.01f) {
            GLES30.glTexParameterf(GLES30.GL_TEXTURE_2D, GL_TEXTURE_MAX_ANISOTROPY_EXT, maxAniso)
        }
        GLUtils.texImage2D(GLES30.GL_TEXTURE_2D, 0, bmp, 0)
        GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D)
        bmp.recycle()
        return id
    }

    /**
     * Converts a tileable grayscale height array into a crisp tangent-space RGB normal map.
     */
    private fun uploadNormalFromHeight(h: FloatArray, size: Int, strength: Float): Int {
        val px = IntArray(size * size)
        fun sample(x: Int, y: Int): Float {
            val wx = ((x % size) + size) % size
            val wy = ((y % size) + size) % size
            return h[wy * size + wx]
        }
        for (y in 0 until size) {
            for (x in 0 until size) {
                val tl = sample(x - 1, y - 1); val t = sample(x, y - 1); val tr = sample(x + 1, y - 1)
                val l = sample(x - 1, y); val r = sample(x + 1, y)
                val bl = sample(x - 1, y + 1); val b = sample(x, y + 1); val br = sample(x + 1, y + 1)
                val dX = (tr + 2f * r + br) - (tl + 2f * l + bl)
                val dY = (bl + 2f * b + br) - (tl + 2f * t + tr)
                var nx = -dX * strength
                var ny = -dY * strength
                var nz = 1f
                val inv = 1f / sqrt(nx * nx + ny * ny + nz * nz)
                nx *= inv; ny *= inv; nz *= inv
                val rr = ((nx * 0.5f + 0.5f) * 255f).toInt().coerceIn(0, 255)
                val gg = ((ny * 0.5f + 0.5f) * 255f).toInt().coerceIn(0, 255)
                val bb = ((nz * 0.5f + 0.5f) * 255f).toInt().coerceIn(0, 255)
                px[y * size + x] = Color.rgb(rr, gg, bb)
            }
        }
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        bmp.setPixels(px, 0, size, 0, 0, size, size)
        return uploadBitmap(bmp, repeat = true)
    }

    private fun extractHeight(bmp: Bitmap): FloatArray {
        val w = bmp.width; val h = bmp.height
        val px = IntArray(w * h)
        bmp.getPixels(px, 0, w, 0, 0, w, h)
        val out = FloatArray(w * h)
        for (i in px.indices) {
            val c = px[i]
            val r = (c shr 16) and 0xFF
            val g = (c shr 8) and 0xFF
            val b = c and 0xFF
            out[i] = (0.299f * r + 0.587f * g + 0.114f * b) / 255f
        }
        return out
    }

    private fun genGrassPbr(size: Int): PbrMaterialTex {
        val rng = Random(11)
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.rgb(86, 118, 52))
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        // Rich soil, clover & sunlit meadow mottling (tiled across edges)
        repeat(120) {
            val x = rng.nextFloat() * size
            val y = rng.nextFloat() * size
            val r = size * (0.04f + rng.nextFloat() * 0.08f)
            val col = when (it % 3) {
                0 -> Color.argb(54, 128, 124, 58)
                1 -> Color.argb(62, 42, 82, 28)
                else -> Color.argb(46, 118, 152, 66)
            }
            for (ox in -1..1) {
                for (oy in -1..1) {
                    val cx = x + ox * size
                    val cy = y + oy * size
                    if (cx + r < 0 || cx - r > size || cy + r < 0 || cy - r > size) continue
                    p.shader = RadialGradient(cx, cy, r, col, Color.TRANSPARENT, Shader.TileMode.CLAMP)
                    c.drawCircle(cx, cy, r, p)
                }
            }
        }
        p.shader = null
        // Fine grass blades for crisp micro-relief
        val bladeCount = (size * size) / 42
        repeat(bladeCount) {
            val x = rng.nextFloat() * size
            val y = rng.nextFloat() * size
            val dx = (rng.nextFloat() - 0.5f) * 5.5f
            val dy = -3.5f - rng.nextFloat() * 9.5f
            p.strokeWidth = 1.0f + rng.nextFloat() * 1.1f
            p.color = when {
                it % 5 == 0 -> Color.argb(120, 158, 190, 84)
                it % 2 == 0 -> Color.argb(115, 40, 74, 24)
                else -> Color.argb(100, 96, 134, 48)
            }
            c.drawLine(x, y, x + dx, y + dy, p)
        }
        val hArr = extractHeight(bmp)
        val nId = uploadNormalFromHeight(hArr, size, 2.3f)
        return PbrMaterialTex(uploadBitmap(bmp, repeat = true), nId)
    }

    private fun genConcretePbr(size: Int): PbrMaterialTex {
        val rng = Random(29)
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.rgb(192, 190, 182))
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        // Weathered mineral variation
        repeat(75) {
            val x = rng.nextFloat() * size
            val y = rng.nextFloat() * size
            val r = size * (0.04f + rng.nextFloat() * 0.1f)
            val col = if (it % 2 == 0) Color.argb(30, 84, 80, 70) else Color.argb(36, 232, 230, 224)
            p.shader = RadialGradient(x, y, r, col, Color.TRANSPARENT, Shader.TileMode.CLAMP)
            c.drawCircle(x, y, r, p)
        }
        p.shader = null
        // Fine sand/aggregate grain
        repeat((size * size) / 48) {
            val v = if (rng.nextBoolean()) 72 else 238
            p.color = Color.argb(46 + rng.nextInt(38), v, v - 2, v - 6)
            val x = rng.nextFloat() * size
            val y = rng.nextFloat() * size
            val w = 1f + rng.nextFloat() * 2.2f
            c.drawRect(x, y, x + w, y + w, p)
        }
        // Subtle expansion joints
        val jointPaint = Paint().apply {
            color = Color.argb(120, 78, 76, 70)
            strokeWidth = maxOf(2f, size / 220f)
        }
        val half = size * 0.5f
        c.drawLine(0f, 0f, size.toFloat(), 0f, jointPaint)
        c.drawLine(0f, half, size.toFloat(), half, jointPaint)
        c.drawLine(0f, 0f, 0f, size.toFloat(), jointPaint)
        c.drawLine(half, 0f, half, size.toFloat(), jointPaint)
        val hiPaint = Paint().apply {
            color = Color.argb(65, 240, 238, 232)
            strokeWidth = maxOf(1f, size / 380f)
        }
        c.drawLine(0f, 3f, size.toFloat(), 3f, hiPaint)
        c.drawLine(0f, half + 3f, size.toFloat(), half + 3f, hiPaint)

        val hArr = extractHeight(bmp)
        val nId = uploadNormalFromHeight(hArr, size, 2.0f)
        return PbrMaterialTex(uploadBitmap(bmp, repeat = true), nId)
    }

    private fun genAsphaltPbr(size: Int): PbrMaterialTex {
        val rng = Random(43)
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.rgb(66, 70, 76))
        val p = Paint()
        // Subtle wear streaks
        repeat(24) {
            val x = rng.nextFloat() * size
            p.color = Color.argb(24, if (it % 2 == 0) 40 else 108, 72, 78)
            c.drawRect(x, 0f, x + size * 0.04f, size.toFloat(), p)
        }
        // Crushed stone asphalt grit
        repeat((size * size) / 26) {
            val lum = 40 + rng.nextInt(76)
            p.color = Color.argb(125, lum, lum + 1, lum + 3)
            val x = rng.nextFloat() * size
            val y = rng.nextFloat() * size
            val s = 1f + rng.nextFloat() * 1.9f
            c.drawRect(x, y, x + s, y + s, p)
        }
        val hArr = extractHeight(bmp)
        val nId = uploadNormalFromHeight(hArr, size, 2.8f)
        return PbrMaterialTex(uploadBitmap(bmp, repeat = true), nId)
    }

    private fun genCorrugatedWallPbr(size: Int): PbrMaterialTex {
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val hArr = FloatArray(size * size)
        val ribs = 16f
        val px = IntArray(size * size)
        for (y in 0 until size) {
            val v = y.toFloat() / size
            val seamDark = if (y % (size / 2) < 3) 0.78f else 1f
            val weather = 1f - 0.14f * (v * v)
            for (x in 0 until size) {
                val u = x.toFloat() / size
                val wave = sin(u * ribs * 2f * PI.toFloat())
                val h = 0.5f + 0.45f * wave
                hArr[y * size + x] = h * seamDark
                val shade = (0.82f + 0.18f * wave) * seamDark * weather
                val r = (232 * shade).toInt().coerceIn(0, 255)
                val g = (229 * shade).toInt().coerceIn(0, 255)
                val b = (222 * shade).toInt().coerceIn(0, 255)
                px[y * size + x] = Color.rgb(r, g, b)
            }
        }
        bmp.setPixels(px, 0, size, 0, 0, size, size)
        val nId = uploadNormalFromHeight(hArr, size, 3.2f)
        return PbrMaterialTex(uploadBitmap(bmp, repeat = true), nId)
    }

    private fun genStandingSeamRoofPbr(size: Int): PbrMaterialTex {
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val hArr = FloatArray(size * size)
        val px = IntArray(size * size)
        val ribStep = size / 12
        for (y in 0 until size) {
            val v = y.toFloat() / size
            val cross = if (y % (size / 2) < 2) 0.84f else 1f
            for (x in 0 until size) {
                val mod = x % ribStep
                val isSeam = mod < 4 || mod == ribStep - 1
                val h = if (isSeam) 0.96f else 0.35f + 0.06f * sin(v * PI.toFloat() * 6f)
                hArr[y * size + x] = h
                val shade = (if (isSeam) 0.72f else 1.0f) * cross
                val base = (196 * shade).toInt().coerceIn(0, 255)
                px[y * size + x] = Color.rgb(base, base + 4.coerceAtMost(255 - base), base + 10.coerceAtMost(255 - base))
            }
        }
        bmp.setPixels(px, 0, size, 0, 0, size, size)
        val nId = uploadNormalFromHeight(hArr, size, 3.4f)
        return PbrMaterialTex(uploadBitmap(bmp, repeat = true), nId)
    }

    private fun genSteelTankPlatePbr(size: Int): PbrMaterialTex {
        val rng = Random(77)
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.rgb(218, 224, 230))
        val p = Paint()
        // Horizontal brushed metal grain
        repeat(size / 2) {
            val y = rng.nextFloat() * size
            val v = 204 + rng.nextInt(32)
            p.color = Color.argb(65, v, v + 3, v + 6)
            c.drawLine(0f, y, size.toFloat(), y, p)
        }
        // Welded panel grid + rivets
        p.color = Color.argb(110, 120, 130, 142)
        p.strokeWidth = 3f
        val rows = 4
        val cols = 4
        for (i in 0 until rows) {
            val y = i * (size / rows.toFloat())
            c.drawLine(0f, y, size.toFloat(), y, p)
        }
        for (j in 0 until cols) {
            val x = j * (size / cols.toFloat())
            c.drawLine(x, 0f, x, size.toFloat(), p)
        }
        p.color = Color.argb(165, 95, 104, 114)
        for (i in 0 until rows) {
            val y = i * (size / rows.toFloat()) + 7f
            var x = 10f
            while (x < size) {
                c.drawCircle(x, y, 2.2f, p)
                x += 22f
            }
        }
        val hArr = extractHeight(bmp)
        val nId = uploadNormalFromHeight(hArr, size, 1.9f)
        return PbrMaterialTex(uploadBitmap(bmp, repeat = true), nId)
    }

    private fun genPlasterPbr(size: Int): PbrMaterialTex {
        val rng = Random(53)
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.rgb(236, 233, 225))
        val p = Paint()
        repeat((size * size) / 55) {
            val v = 212 + rng.nextInt(36)
            p.color = Color.argb(40, v, v - 2, v - 6)
            val x = rng.nextFloat() * size
            val y = rng.nextFloat() * size
            c.drawRect(x, y, x + 2.5f, y + 2.5f, p)
        }
        val hArr = extractHeight(bmp)
        val nId = uploadNormalFromHeight(hArr, size, 1.1f)
        return PbrMaterialTex(uploadBitmap(bmp, repeat = true), nId)
    }

    private fun genMudPebblePbr(size: Int): PbrMaterialTex {
        val rng = Random(61)
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.rgb(112, 94, 68))
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        repeat(650) {
            val v = 86 + rng.nextInt(98)
            p.color = Color.argb(215, v, v - 10, v - 24)
            val rx = 3f + rng.nextFloat() * (size * 0.025f)
            val ry = 2f + rng.nextFloat() * (size * 0.02f)
            val x = rng.nextFloat() * size
            val y = rng.nextFloat() * size
            c.drawOval(x - rx, y - ry, x + rx, y + ry, p)
        }
        val hArr = extractHeight(bmp)
        val nId = uploadNormalFromHeight(hArr, size, 3.0f)
        return PbrMaterialTex(uploadBitmap(bmp, repeat = true), nId)
    }

    private fun genWoodPlankPbr(size: Int): PbrMaterialTex {
        val rng = Random(89)
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val planks = 8
        val ph = size / planks.toFloat()
        val p = Paint()
        for (i in 0 until planks) {
            val y0 = i * ph
            val tone = 112 + rng.nextInt(44)
            c.drawRect(0f, y0, size.toFloat(), y0 + ph, p.apply {
                color = Color.rgb(tone, (tone * 0.71f).toInt(), (tone * 0.42f).toInt())
            })
            repeat(28) {
                val gy = y0 + rng.nextFloat() * ph
                p.color = Color.argb(46, tone - 35, (tone - 35) * 7 / 10, 20)
                c.drawLine(0f, gy, size.toFloat(), gy + (rng.nextFloat() - 0.5f) * 3f, p)
            }
            p.color = Color.rgb(42, 28, 16)
            c.drawRect(0f, y0, size.toFloat(), y0 + 4f, p)
        }
        val hArr = extractHeight(bmp)
        val nId = uploadNormalFromHeight(hArr, size, 3.0f)
        return PbrMaterialTex(uploadBitmap(bmp, repeat = true), nId)
    }

    private fun genWaterNormal(size: Int): Int {
        val h = FloatArray(size * size)
        val tau = (PI * 2.0).toFloat()
        for (y in 0 until size) {
            for (x in 0 until size) {
                val u = x.toFloat() / size
                val v = y.toFloat() / size
                val w = sin((u * 2f + v * 3f) * tau) * 0.36f +
                    cos((u * 5f - v * 2f) * tau) * 0.24f +
                    sin((u * 7f + v * 6f) * tau) * 0.16f +
                    cos((u * 11f - v * 9f) * tau) * 0.12f +
                    sin((u * 16f + v * 13f) * tau) * 0.08f
                h[y * size + x] = w * 0.5f + 0.5f
            }
        }
        return uploadNormalFromHeight(h, size, 3.4f)
    }

    private fun genWindowFacade(size: Int): Bitmap {
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val bg = Paint().apply {
            shader = LinearGradient(
                0f, 0f, 0f, size.toFloat(),
                intArrayOf(Color.rgb(98, 146, 198), Color.rgb(54, 88, 126), Color.rgb(34, 52, 76)),
                null,
                Shader.TileMode.CLAMP
            )
        }
        c.drawRect(0f, 0f, size.toFloat(), size.toFloat(), bg)
        // Subtle interior ceiling blind stripes
        val bp = Paint().apply { color = Color.argb(38, 220, 238, 255) }
        var yy = size * 0.12f
        while (yy < size * 0.42f) {
            c.drawRect(0f, yy, size.toFloat(), yy + 5f, bp)
            yy += 16f
        }
        // Metallic mullions
        val frame = Paint().apply {
            color = Color.rgb(44, 52, 64)
            style = Paint.Style.STROKE
            strokeWidth = size * 0.06f
        }
        c.drawRect(0f, 0f, size.toFloat(), size.toFloat(), frame)
        frame.strokeWidth = size * 0.028f
        c.drawLine(size * 0.5f, 0f, size * 0.5f, size.toFloat(), frame)
        c.drawLine(0f, size * 0.52f, size.toFloat(), size * 0.52f, frame)
        return bmp
    }

    private fun genFoam(size: Int): Bitmap {
        val rng = Random(42)
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        repeat(360) {
            val x = rng.nextFloat() * size
            val y = rng.nextFloat() * size
            val r = 4f + rng.nextFloat() * (size * 0.045f)
            p.shader = RadialGradient(
                x, y, r,
                Color.argb(120 + rng.nextInt(120), 250, 253, 255),
                Color.TRANSPARENT,
                Shader.TileMode.CLAMP
            )
            c.drawCircle(x, y, r, p)
        }
        return bmp
    }

    private fun genRadialGlow(size: Int): Bitmap {
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val half = size * 0.5f
        val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = RadialGradient(
                half, half, half,
                intArrayOf(
                    Color.argb(255, 255, 255, 255),
                    Color.argb(180, 255, 236, 195),
                    Color.argb(55, 255, 200, 125),
                    Color.argb(0, 255, 190, 100)
                ),
                floatArrayOf(0f, 0.24f, 0.62f, 1f),
                Shader.TileMode.CLAMP
            )
        }
        c.drawCircle(half, half, half, p)
        return bmp
    }

    private fun genSmokePuff(size: Int): Bitmap {
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val half = size * 0.5f
        val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = RadialGradient(
                half, half, half,
                intArrayOf(
                    Color.argb(215, 245, 248, 252),
                    Color.argb(130, 224, 230, 238),
                    Color.argb(0, 210, 218, 228)
                ),
                floatArrayOf(0f, 0.48f, 1f),
                Shader.TileMode.CLAMP
            )
        }
        c.drawCircle(half, half, half, p)
        return bmp
    }

    private fun genPpliDecal(w: Int, h: Int): Bitmap {
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.rgb(246, 248, 250))
        val bar = Paint().apply { color = Color.rgb(195, 20, 27) }
        c.drawRect(0f, 0f, w.toFloat(), h * 0.14f, bar)
        bar.color = Color.rgb(11, 95, 209)
        c.drawRect(0f, h * 0.86f, w.toFloat(), h.toFloat(), bar)
        val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(11, 68, 162)
            textSize = h * 0.58f
            textAlign = Paint.Align.CENTER
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        c.drawText("PPLI", w * 0.5f, h * 0.70f, p)
        return bmp
    }

    private fun genSignBoard(
        w: Int, h: Int,
        bgColor: Int,
        accentColor: Int,
        title: String,
        subtitle: String,
        darkText: Boolean = false
    ): Bitmap {
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(bgColor)
        val acc = Paint().apply { color = accentColor }
        c.drawRect(0f, h * 0.84f, w.toFloat(), h.toFloat(), acc)
        val border = Paint().apply {
            color = if (darkText) Color.argb(180, 20, 24, 28) else Color.argb(180, 255, 255, 255)
            style = Paint.Style.STROKE
            strokeWidth = 6f
        }
        c.drawRect(3f, 3f, w - 3f, h - 3f, border)
        val fg = if (darkText) Color.rgb(20, 22, 26) else Color.WHITE
        val tp = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = fg
            textAlign = Paint.Align.CENTER
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            textSize = h * 0.34f
        }
        // Shrink font smoothly if title is wide
        val measured = tp.measureText(title)
        if (measured > w * 0.88f) tp.textSize *= (w * 0.88f) / measured
        c.drawText(title, w * 0.5f, h * 0.46f, tp)

        val sp = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = if (darkText) Color.rgb(42, 46, 52) else Color.rgb(218, 232, 252)
            textAlign = Paint.Align.CENTER
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            textSize = h * 0.19f
        }
        c.drawText(subtitle, w * 0.5f, h * 0.72f, sp)
        return bmp
    }

    /**
     * Vertical furrowed tropical tree bark PBR texture + Sobel normal map.
     */
    private fun genBarkPbr(size: Int): PbrMaterialTex {
        val rng = Random(303)
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val px = IntArray(size * size)
        val hMap = FloatArray(size * size)
        for (y in 0 until size) {
            val fy = y.toFloat() / size
            for (x in 0 until size) {
                val fx = x.toFloat() / size
                val furrow = sin(fx * 2f * PI.toFloat() * 14f + sin(fy * 2f * PI.toFloat() * 3f) * 1.4f) * 0.5f + 0.5f
                val ridge = sin(fx * 2f * PI.toFloat() * 32f + fy * 6.28f) * 0.5f + 0.5f
                val cross = sin(fy * 2f * PI.toFloat() * 16f + fx * 12f) * 0.5f + 0.5f
                val n = rng.nextFloat() * 0.14f
                val h = (furrow * 0.58f + ridge * 0.24f + cross * 0.10f + n).coerceIn(0f, 1f)
                hMap[y * size + x] = h
                val r = (62 + h * 54).toInt().coerceIn(0, 255)
                val g = (48 + h * 42).toInt().coerceIn(0, 255)
                val b = (34 + h * 28).toInt().coerceIn(0, 255)
                px[y * size + x] = Color.rgb(r, g, b)
            }
        }
        bmp.setPixels(px, 0, size, 0, 0, size, size)
        return PbrMaterialTex(uploadBitmap(bmp, repeat = true), uploadNormalFromHeight(hMap, size, 3.2f))
    }

    /**
     * Crisp alpha-cutout broadleaf foliage cluster sprig with 85+ overlapping individually painted leaves.
     */
    private fun genLeafCluster(size: Int): Bitmap {
        val rng = Random(717)
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.TRANSPARENT)

        // Subtle woody inner twigs
        val twig = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(66, 52, 34)
            strokeWidth = size * 0.016f
            strokeCap = Paint.Cap.ROUND
        }
        val cx = size * 0.5f; val cy = size * 0.54f
        c.drawLine(cx, size * 0.92f, cx, size * 0.34f, twig)
        c.drawLine(cx, size * 0.68f, size * 0.26f, size * 0.42f, twig)
        c.drawLine(cx, size * 0.64f, size * 0.76f, size * 0.40f, twig)
        c.drawLine(cx, size * 0.48f, size * 0.34f, size * 0.24f, twig)
        c.drawLine(cx, size * 0.46f, size * 0.68f, size * 0.22f, twig)

        val leafP = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
        val veinP = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = size * 0.004f
        }
        val path = Path()

        // Draw 92 varied tropical almond leaves in back-to-front brightness order
        for (i in 0 until 92) {
            val layer = i / 92f // deeper dark leaves first, bright sunlit tips on top
            val ang = rng.nextFloat() * 2f * PI.toFloat()
            val rad = sqrt(rng.nextFloat()) * size * 0.38f
            val lx = cx + cos(ang) * rad * 1.05f
            val ly = cy + sin(ang) * rad * 0.92f - layer * size * 0.04f
            val rotDeg = (ang * 180f / PI.toFloat()) + (rng.nextFloat() - 0.5f) * 90f
            val len = size * (0.095f + rng.nextFloat() * 0.068f)
            val wid = len * (0.44f + rng.nextFloat() * 0.14f)

            val shade = 0.55f + layer * 0.58f + (rng.nextFloat() - 0.5f) * 0.18f
            val r = (54f * shade + layer * 26f).toInt().coerceIn(22, 165)
            val g = (108f * shade + layer * 34f).toInt().coerceIn(46, 215)
            val b = (36f * shade + layer * 10f).toInt().coerceIn(16, 110)

            c.save()
            c.translate(lx, ly)
            c.rotate(rotDeg)
            path.reset()
            path.moveTo(-len * 0.5f, 0f)
            path.quadTo(0f, -wid * 0.85f, len * 0.5f, 0f)
            path.quadTo(0f, wid * 0.85f, -len * 0.5f, 0f)
            path.close()
            leafP.color = Color.argb(255, r, g, b)
            c.drawPath(path, leafP)
            veinP.color = Color.argb(115, (r + 32).coerceAtMost(255), (g + 42).coerceAtMost(255), (b + 16).coerceAtMost(255))
            c.drawLine(-len * 0.42f, 0f, len * 0.42f, 0f, veinP)
            c.restore()
        }
        return bmp
    }

    /**
     * Crisp alpha-cutout feathered pine bough card running u=0 (trunk base) to u=1 (pointed tip).
     */
    private fun genPineBough(size: Int): Bitmap {
        val rng = Random(818)
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.TRANSPARENT)

        val midY = size * 0.5f
        val twig = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(74, 54, 34)
            strokeWidth = size * 0.022f
            strokeCap = Paint.Cap.ROUND
        }
        c.drawLine(0f, midY, size * 0.94f, midY, twig)

        val needle = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            strokeCap = Paint.Cap.ROUND
        }
        // Lateral sub-twigs & dense pine needle sprays
        for (i in 0 until 26) {
            val u = 0.04f + (i / 25f) * 0.90f
            val bx = u * size
            val spread = (1f - u * 0.72f) * size * 0.44f
            for (side in listOf(-1f, 1f)) {
                val tx = (bx + spread * 0.55f).coerceAtMost(size * 0.99f)
                val ty = midY + side * spread
                needle.color = Color.rgb(58, 44, 30)
                needle.strokeWidth = size * 0.009f
                c.drawLine(bx, midY, tx, ty, needle)

                // Individual fanning pine needles along sub-twig
                val steps = 11
                for (k in 0..steps) {
                    val f = k.toFloat() / steps
                    val nx0 = bx + (tx - bx) * f
                    val ny0 = midY + (ty - midY) * f
                    val nLen = size * (0.048f + rng.nextFloat() * 0.036f) * (1f - u * 0.35f)
                    val baseAng = kotlin.math.atan2(side * spread, spread * 0.55f)
                    for (s in -1..1) {
                        val ang = baseAng + s * 0.52f + (rng.nextFloat() - 0.5f) * 0.2f
                        val bright = 0.65f + u * 0.45f + f * 0.22f
                        needle.color = Color.rgb(
                            (28f * bright).toInt().coerceIn(14, 110),
                            (74f * bright).toInt().coerceIn(36, 165),
                            (34f * bright).toInt().coerceIn(16, 95)
                        )
                        needle.strokeWidth = size * 0.011f
                        c.drawLine(nx0, ny0, nx0 + cos(ang) * nLen, ny0 + sin(ang) * nLen, needle)
                    }
                }
            }
        }
        return bmp
    }

    /**
     * Lush feathered coconut palm frond running u=0 (stem base) to u=1 (pointed tip).
     */
    private fun genPalmFrond(size: Int): Bitmap {
        val rng = Random(919)
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.TRANSPARENT)
        val midY = size * 0.5f

        val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
        val path = Path()

        // 42 sweeping individual leaflets per side
        val pairs = 42
        for (i in 0 until pairs) {
            val u = 0.06f + (i.toFloat() / pairs) * 0.90f
            val bx = u * size
            // Natural wide palm silhouette tapering at base & tip
            val env = sin(u * PI.toFloat()).let { s -> s * (0.45f + 0.55f * (1f - u * 0.45f)) }
            val len = size * 0.46f * env
            val w = size * 0.019f * (0.7f + 0.35f * env)
            val sweep = len * (0.28f + u * 0.36f)
            for (side in listOf(-1f, 1f)) {
                val shade = 0.72f + u * 0.35f + (rng.nextFloat() - 0.5f) * 0.14f
                val r = (56f * shade + u * 22f).toInt().coerceIn(24, 155)
                val g = (118f * shade + u * 24f).toInt().coerceIn(54, 200)
                val b = (32f * shade).toInt().coerceIn(14, 90)
                p.color = Color.argb(255, r, g, b)
                path.reset()
                path.moveTo(bx - w * 0.5f, midY)
                path.quadTo(bx + sweep * 0.4f, midY + side * len * 0.55f, (bx + sweep).coerceAtMost(size.toFloat()), midY + side * len)
                path.quadTo(bx + sweep * 0.55f + w, midY + side * len * 0.48f, bx + w * 0.5f, midY)
                path.close()
                c.drawPath(path, p)
            }
        }

        // Strong central rachis stem drawn cleanly on top
        val stem = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(92, 126, 42)
            strokeCap = Paint.Cap.ROUND
        }
        for (i in 0 until 20) {
            val u0 = i / 20f; val u1 = (i + 1) / 20f
            stem.strokeWidth = size * (0.032f * (1f - u0 * 0.76f))
            c.drawLine(u0 * size, midY, u1 * size, midY, stem)
        }
        return bmp
    }

    /**
     * Seamless vertical streaky falling-water froth texture for parabolic effluent waterfall.
     */
    private fun genStreamFoam(size: Int): Bitmap {
        val rng = Random(515)
        val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.argb(145, 196, 236, 252))
        val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            strokeCap = Paint.Cap.ROUND
        }
        repeat(240) {
            val x = rng.nextFloat() * size
            val y = rng.nextFloat() * size
            val h = size * (0.14f + rng.nextFloat() * 0.34f)
            val w = 2.5f + rng.nextFloat() * 9.5f
            val alpha = 75 + rng.nextInt(165)
            p.color = Color.argb(alpha, 235 + rng.nextInt(20), 247 + rng.nextInt(8), 255)
            p.strokeWidth = w
            c.drawLine(x, y - h * 0.5f, x, y + h * 0.5f, p)
            // Seamless vertical wrap
            if (y - h * 0.5f < 0f) c.drawLine(x, y + size - h * 0.5f, x, y + size + h * 0.5f, p)
            if (y + h * 0.5f > size) c.drawLine(x, y - size - h * 0.5f, x, y - size + h * 0.5f, p)
        }
        return bmp
    }
}
