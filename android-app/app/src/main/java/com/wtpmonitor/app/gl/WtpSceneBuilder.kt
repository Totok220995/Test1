package com.wtpmonitor.app.gl

import com.wtpmonitor.app.data.Area
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random

data class Pump3DHandle(
    val key: String,
    val focus: Vec3f,
    val motorMesh: GlMesh,
    val fanMesh: GlMesh?,
    val fanPivot: Vec3f?,
    val lampPos: Vec3f,
    val ledGreenPos: Vec3f?,
    val ledRedPos: Vec3f?,
    val isWell: Boolean
)

data class FlowSegment(
    val pts: List<Vec3f>,
    val cumLen: FloatArray,
    val totalLen: Float,
    val coreMesh: GlMesh,
    val activeFn: () -> Boolean
)

data class ZoneDef3D(
    val id: String,
    val area: Area?,
    val name: String,
    val short: String,
    val keys: List<String>,
    val cx: Float,
    val cz: Float,
    val w: Float,
    val d: Float,
    val colorRgb: Int,
    val camTarget: Vec3f,
    val camR: Float,
    val camAz: Float,
    val camPol: Float
)

data class LabelAnchor3D(
    val id: String,
    val text: String,
    val pos: Vec3f,
    val bgHex: Int,
    val fgHex: Int,
    val areaOnly: Area? = null
)

object PlantZones3D {
    val COMMON = listOf(
        ZoneDef3D("kantor", null, "Kantor Operasional", "Kantor", emptyList(), -4f, 30f, 18f, 12f, 0x2F86EE, Vec3f(-4f, 2.2f, 29f), 26f, 0.38f, 1.02f),
        ZoneDef3D("parkir", null, "Parkiran", "Parkir", emptyList(), 18f, 31f, 20f, 13f, 0x6B7A90, Vec3f(18f, 1.5f, 31f), 29f, 0.32f, 0.98f),
        ZoneDef3D("pos", null, "Pos Satpam", "Satpam", emptyList(), -23f, 38f, 7f, 7f, 0xD6479A, Vec3f(-21f, 1.8f, 39f), 17f, 0.32f, 1.04f),
        ZoneDef3D("panel", null, "Ruang Panel Listrik", "Panel", emptyList(), -27f, -9f, 10f, 8f, 0xE08A1E, Vec3f(-27f, 1.8f, -9f), 18f, 0.42f, 1.02f),
        ZoneDef3D("chem", null, "Gudang Chemical B3", "Chemical", emptyList(), -28f, 12f, 12f, 10f, 0x12A98A, Vec3f(-28f, 1.8f, 12f), 21f, 0.42f, 1.02f)
    )

    val UTL = listOf(
        ZoneDef3D("sumur", Area.UTL, "Area Sumur", "Sumur", listOf("SUM1", "SUM2", "SUM3", "SUM4"), -4.5f, -3f, 14.5f, 7f, 0x2F86EE, Vec3f(-4.5f, 1.4f, -3f), 17f, 0.38f, 1.0f),
        ZoneDef3D("dist", Area.UTL, "Tanki Distribusi", "Distribusi", listOf("DIS1", "DIS2"), 10.5f, -3f, 15.5f, 8.8f, 0x12A98A, Vec3f(10f, 2.0f, -3f), 19f, 0.52f, 0.98f),
        ZoneDef3D("uv", Area.UTL, "Area WTP UV", "WTP UV", listOf("UV1", "UV2"), 1.5f, 9f, 22f, 7.6f, 0x6A5BE2, Vec3f(1f, 1.8f, 9f), 21f, 0.34f, 0.98f)
    ) + COMMON

    val WWT = listOf(
        ZoneDef3D("inf", Area.WWT, "Influent & Screening", "Influent", listOf("INF1", "INF2"), -4.5f, -38f, 19f, 9f, 0x2F86EE, Vec3f(-4.5f, 1.6f, -38f), 22f, 0.34f, 0.98f),
        ZoneDef3D("pit", Area.WWT, "Primary & Pump Pit", "Primary · Pit", listOf("PIT1", "PIT2"), 11.5f, -38f, 13f, 9f, 0x12A98A, Vec3f(11.5f, 1.8f, -38f), 19f, 0.32f, 0.98f),
        ZoneDef3D("eq", Area.WWT, "Bak Ekualisasi", "Ekualisasi", emptyList(), 22f, -38f, 6.5f, 6f, 0xE08A1E, Vec3f(22f, 1.4f, -38f), 14f, 0.32f, 0.98f),
        ZoneDef3D("bio", Area.WWT, "Biologis / Aerasi", "Aerasi", emptyList(), -5f, -26f, 12f, 7f, 0x6A5BE2, Vec3f(-5f, 1.4f, -26f), 18f, 0.34f, 0.98f),
        ZoneDef3D("sec", Area.WWT, "Secondary & RAS", "Secondary", listOf("SEC1", "SEC2"), 5f, -24f, 10f, 10f, 0xD6479A, Vec3f(5f, 2.0f, -24f), 18f, 0.30f, 0.98f),
        ZoneDef3D("eff", Area.WWT, "Effluent & Sungai", "Effluent", emptyList(), 19f, -26f, 14f, 8f, 0x12A98A, Vec3f(19f, 1.4f, -25f), 21f, -0.14f, 1.02f)
    ) + COMMON

    fun forArea(area: Area): List<ZoneDef3D> = if (area == Area.WWT) WWT else UTL
}

data class StreetLampPos(val x: Float, val z: Float)
data class FishAnim(val baseZ: Float, val offX: Float, val speed: Float, val phase: Float, val scale: Float)

data class WtpScene(
    val skyDome: GlMesh,
    val ground: GlMesh,
    val hills: GlMesh,
    val concrete: GlMesh,
    val asphalt: GlMesh,
    val paveMatte: GlMesh,
    val roofMetal: GlMesh,
    val steel: GlMesh,
    val factoryWall: GlMesh,
    val plasterWall: GlMesh,
    val woodDeck: GlMesh,
    val windows: GlMesh,
    val signIndofood: GlMesh,
    val signKantor: GlMesh,
    val signSatpam: GlMesh,
    val signPanel: GlMesh,
    val signChemical: GlMesh,
    val riverMud: GlMesh,
    val riverWater: GlMesh,
    val riverFoam: GlMesh,
    val basinWater: GlMesh,
    val trunksRocks: GlMesh,
    val treeTrunks: GlMesh,
    val foliage: GlMesh,
    val pineFoliage: GlMesh,
    val palmFoliage: GlMesh,
    val pipesWater: GlMesh,
    val pipesWaste: GlMesh,
    val lampBulbs: GlMesh,
    val uvPanel: GlMesh,
    val rotaryDrum: GlMesh,
    val clarifierArm1: GlMesh,
    val clarifierArm2: GlMesh,
    val gateBoom: GlMesh,
    val gatePivot: Vec3f,
    val pumpStatic: GlMesh,
    val pumpHandles: List<Pump3DHandle>,
    val unitSphere: GlMesh,
    val unitRing: GlMesh,
    val unitQuad: GlMesh,
    val unitBillboard: GlMesh,
    val flowRingMesh: GlMesh,
    val selRingMesh: GlMesh,
    val flows: List<FlowSegment>,
    val truckBody: GlMesh,
    val truckDecal: GlMesh,
    val truckWheel: GlMesh,
    val birdBody: GlMesh,
    val birdWingL: GlMesh,
    val birdWingR: GlMesh,
    val duckMesh: GlMesh,
    val fishKoi: GlMesh,
    val fishGold: GlMesh,
    val fishSilver: GlMesh,
    val workerBody: GlMesh,
    val opBodyUtl: GlMesh,
    val opBodyWwt: GlMesh,
    val ghostMesh: GlMesh,
    val ghostFaceMesh: GlMesh,
    val flagRedMesh: GlMesh,
    val flagWhiteMesh: GlMesh,
    val lampPositions: List<StreetLampPos>,
    val fishList: List<FishAnim>,
    val labelAnchors: List<LabelAnchor3D>,
    val outfallPipeX: Float,
    val outfallPipeY: Float,
    val riverOutfallX: Float,
    val riverOutfallZ: Float,
    val chimneyTop: Vec3f,
    val aerationBubbles: List<Vec3f>,
    val outfallCore: GlMesh,
    val outfallFoam: GlMesh,
    val outfallSplash: GlMesh
) {
    fun dispose() {
        listOf(
            skyDome, ground, hills, concrete, asphalt, paveMatte, roofMetal, steel,
            factoryWall, plasterWall, woodDeck, windows,
            signIndofood, signKantor, signSatpam, signPanel, signChemical,
            riverMud, riverWater, riverFoam, basinWater, trunksRocks, treeTrunks,
            foliage, pineFoliage, palmFoliage,
            pipesWater, pipesWaste, lampBulbs, uvPanel, rotaryDrum,
            clarifierArm1, clarifierArm2, gateBoom, pumpStatic, unitSphere, unitRing,
            unitQuad, unitBillboard, flowRingMesh, selRingMesh,
            truckBody, truckDecal, truckWheel,
            birdBody, birdWingL, birdWingR, duckMesh, fishKoi, fishGold, fishSilver,
            workerBody, opBodyUtl, opBodyWwt, ghostMesh, ghostFaceMesh,
            flagRedMesh, flagWhiteMesh, outfallCore, outfallFoam, outfallSplash
        ).forEach { it.dispose() }
        pumpHandles.forEach {
            it.motorMesh.dispose()
            it.fanMesh?.dispose()
        }
        flows.forEach { it.coreMesh.dispose() }
    }
}

object WtpSceneBuilder {

    fun riverCenterX(z: Float): Float = 31.5f + 3.2f * sin(z / 14f)

    fun build(isPumpOn: (String) -> Boolean): WtpScene {
        val rng = Random(12345)
        val WD = -10f
        val Z1 = -28f + WD   // -38f
        val ZC = -21.5f + WD // -31.5f
        val Z2 = -16f + WD   // -26f

        val groundB = MeshBuilder()
        val hillsB = MeshBuilder()
        val concB = MeshBuilder()
        val asphaltB = MeshBuilder()
        val matteB = MeshBuilder()
        val roofB = MeshBuilder()
        val steelB = MeshBuilder()
        val wallB = MeshBuilder()
        val plasterB = MeshBuilder()
        val woodB = MeshBuilder()
        val winB = MeshBuilder()
        val mudB = MeshBuilder()
        val rWaterB = MeshBuilder()
        val foamB = MeshBuilder()
        val bWaterB = MeshBuilder()
        val trunksB = MeshBuilder()
        val barkB = MeshBuilder()
        val leafB = MeshBuilder()
        val pineLeafB = MeshBuilder()
        val palmLeafB = MeshBuilder()
        val pipeWB = MeshBuilder()
        val pipeWasteB = MeshBuilder()
        val lampB = MeshBuilder()
        val pumpStaticB = MeshBuilder()

        val signIndofoodB = MeshBuilder()
        val signKantorB = MeshBuilder()
        val signSatpamB = MeshBuilder()
        val signPanelB = MeshBuilder()
        val signChemB = MeshBuilder()

        // 1. Sky dome & Valley terrain
        val skyB = MeshBuilder().sphere(1f, rings = 24, sectors = 36)
        groundB.planeXZ(260f, 260f, 0f, -0.08f, -2f, 0xFFFFFF, uRep = 22f, vRep = 22f)
        hillsB.valleyHills(innerR = 92f, outerR = 255f, rings = 10, sectors = 64)

        // Concrete pad helper with chamfered color curb & subtle drainage corners
        fun pad(cx: Float, cz: Float, w: Float, d: Float, borderHex: Int) {
            concB.box(w, 0.14f, d, cx, 0.0f, cz, 0xDEDCD4, tile = 4.2f)
            matteB.box(w + 0.16f, 0.16f, 0.2f, cx, 0.01f, cz - d / 2f, borderHex)
            matteB.box(w + 0.16f, 0.16f, 0.2f, cx, 0.01f, cz + d / 2f, borderHex)
            matteB.box(0.2f, 0.16f, d + 0.16f, cx - w / 2f, 0.01f, cz, borderHex)
            matteB.box(0.2f, 0.16f, d + 0.16f, cx + w / 2f, 0.01f, cz, borderHex)
        }

        // Yellow safety bollard helper
        fun bollard(x: Float, z: Float, yBase: Float = 0.07f) {
            matteB.cylinder(0.085f, 0.095f, 0.85f, x, yBase + 0.425f, z, 8, 0xE8B21C)
            matteB.cylinder(0.098f, 0.098f, 0.14f, x, yBase + 0.62f, z, 8, 0x1E2228)
        }

        // Process & facility pads
        pad(-4.75f, -3f, 14.0f, 6.8f, 0x4A7AC2)
        pad(10.75f, -3f, 15.8f, 8.8f, 0x3D8F6E)
        pad(1.5f, 9f, 22.4f, 7.6f, 0x6761B2)
        pad(5.5f, Z1 + 1f, 40.5f, 9.2f, 0x4A7AC2)
        pad(4f, Z2 + 1.25f, 31.5f, 12.9f, 0x3D8F6E)
        pad(-22.8f, Z1, 13.5f, 10.6f, 0x7A7E86)
        pad(-4f, 30f, 18.6f, 12.6f, 0x4A7AC2)
        pad(18f, 31f, 20.4f, 13.4f, 0x6B7280)
        pad(-23f, 38f, 6.4f, 6.4f, 0xC0392B)
        pad(-27f, -9f, 10.8f, 8.6f, 0xE8B21C)
        pad(-28.5f, 12f, 12.8f, 10.6f, 0x228666)

        // Asphalt roads with curbs & dashed markings
        asphaltB.box(68f, 0.07f, 3.6f, -12f, -0.03f, 2.6f, 0x464A52, tile = 4f)
        asphaltB.box(3.8f, 0.07f, 88f, -17f, -0.03f, 3f, 0x464A52, tile = 4f)
        asphaltB.box(16f, 0.07f, 3.4f, -8f, -0.02f, 40f, 0x464A52, tile = 4f)
        // Concrete road curbs
        concB.box(68f, 0.14f, 0.22f, -12f, 0.01f, 0.72f, 0xC8C6BE, tile = 3f)
        concB.box(68f, 0.14f, 0.22f, -12f, 0.01f, 4.48f, 0xC8C6BE, tile = 3f)
        // Road centerlines
        var rxLine = -44f
        while (rxLine < 20f) {
            matteB.box(1.35f, 0.02f, 0.12f, rxLine, 0.015f, 2.6f, 0xECEADE)
            rxLine += 3.2f
        }
        var rzLine = -36f
        while (rzLine < 42f) {
            matteB.box(0.12f, 0.02f, 1.35f, -17f, 0.015f, rzLine, 0xECEADE)
            rzLine += 3.4f
        }
        // Speed bump near security gate
        matteB.box(3.6f, 0.06f, 0.52f, -17f, 0.02f, 36.5f, 0xE8B21C)
        matteB.box(3.6f, 0.065f, 0.16f, -17f, 0.02f, 36.5f, 0x1F2329)

        // Sidewalk connecting Kantor to main road
        concB.box(2.6f, 0.09f, 18f, -13.2f, 0.0f, 20f, 0xDCDAD2, tile = 2.5f)

        // Perimeter industrial fence with concrete wall base + galvanized posts + rails
        concB.box(72f, 0.55f, 0.24f, -12f, 0.25f, -47f, 0xCECCC4, tile = 4f)
        concB.box(28.5f, 0.55f, 0.24f, -33.75f, 0.25f, 45f, 0xCECCC4, tile = 4f)
        concB.box(38.5f, 0.55f, 0.24f, 4.75f, 0.25f, 45f, 0xCECCC4, tile = 4f)
        concB.box(0.24f, 0.55f, 92f, -48f, 0.25f, -1f, 0xCECCC4, tile = 4f)

        var fx = -48f
        while (fx <= 24f) {
            steelB.cylinder(0.055f, 0.055f, 1.55f, fx, 1.1f, -47f, 6, 0xB9C2CA, caps = true)
            if (fx < -19.8f || fx > -14.2f) {
                steelB.cylinder(0.055f, 0.055f, 1.55f, fx, 1.1f, 45f, 6, 0xB9C2CA, caps = true)
            }
            fx += 3.2f
        }
        var fz = -47f
        while (fz <= 45f) {
            steelB.cylinder(0.055f, 0.055f, 1.55f, -48f, 1.1f, fz, 6, 0xB9C2CA, caps = true)
            fz += 3.2f
        }
        listOf(1.1f, 1.72f).forEach { y ->
            steelB.box(72f, 0.05f, 0.05f, -12f, y, -47f, 0xB9C2CA)
            steelB.box(28.5f, 0.05f, 0.05f, -33.75f, y, 45f, 0xB9C2CA)
            steelB.box(38.5f, 0.05f, 0.05f, 4.75f, y, 45f, 0xB9C2CA)
            steelB.box(0.05f, 0.05f, 92f, -48f, y, -1f, 0xB9C2CA)
        }

        // Street lamp poles (21 poles with stepped base, curved neck arm, & LED luminaire)
        val lampPositions = listOf(
            StreetLampPos(-16f, 1f), StreetLampPos(-4f, 1f), StreetLampPos(10f, 1f),
            StreetLampPos(20f, -7f), StreetLampPos(-14f, -22f), StreetLampPos(14f, -43f),
            StreetLampPos(-12f, 15f), StreetLampPos(14f, 15f), StreetLampPos(-6f, -44f),
            StreetLampPos(6f, -44f), StreetLampPos(20f, -44f), StreetLampPos(-6f, -32.5f),
            StreetLampPos(6f, -32.5f), StreetLampPos(20f, -32.5f), StreetLampPos(-19.5f, 30f),
            StreetLampPos(-15f, 21f), StreetLampPos(6f, 23f), StreetLampPos(30f, 38f),
            StreetLampPos(-21f, -4f), StreetLampPos(-21f, 16f), StreetLampPos(-34f, 38f)
        )
        lampPositions.forEach { lp ->
            concB.cylinder(0.18f, 0.22f, 0.26f, lp.x, 0.13f, lp.z, 8, 0xB9B8B0)
            matteB.cylinder(0.065f, 0.105f, 4.6f, lp.x, 2.52f, lp.z, 8, 0x2B313A)
            matteB.segment(Vec3f(lp.x, 4.65f, lp.z), Vec3f(lp.x + 0.55f, 4.82f, lp.z), 0.048f, 6, 0x2B313A, caps = true)
            matteB.box(0.65f, 0.12f, 0.32f, lp.x + 0.62f, 4.79f, lp.z, 0x242A33)
            lampB.box(0.48f, 0.05f, 0.24f, lp.x + 0.62f, 4.71f, lp.z, 0xFFF5D8)
        }

        // Lush Multi-Species Botanical Trees (alpha-cutout leafy canopies, tiered pine boughs, feathered arched palms)
        var treeCount = 0
        var tries = 0
        while (treeCount < 235 && tries < 2400) {
            tries++
            val tx = -88f + rng.nextFloat() * 176f
            val tz = -92f + rng.nextFloat() * 176f
            if (tx > -51f && tx < 44f && tz > -51f && tz < 49f) continue
            val sc = 0.85f + rng.nextFloat() * 0.92f
            val kind = rng.nextFloat()
            when {
                kind < 0.22f -> {
                    // Conifer pine with tiered radial drooping feathered needle boughs
                    barkB.cylinder(0.08f * sc, 0.21f * sc, 6.2f * sc, tx, 3.1f * sc, tz, 7, 0x8F765D)
                    val tiers = 6
                    for (t in 0 until tiers) {
                        val u = t.toFloat() / (tiers - 1)
                        val y = (1.65f + u * 4.15f) * sc
                        val bLen = (2.35f - u * 1.55f) * sc
                        val bWid = (1.35f - u * 0.72f) * sc
                        val droop = (0.68f - u * 0.36f) * sc
                        val boughs = if (u > 0.75f) 5 else 7
                        val twist = t * 0.62f + treeCount * 0.31f
                        for (k in 0 until boughs) {
                            val a = twist + k * (2f * PI.toFloat() / boughs) + (rng.nextFloat() - 0.5f) * 0.22f
                            val tint = if ((k + t) % 2 == 0) 0xCFE8D2 else 0xB8D8BE
                            pineLeafB.pineBough(tx, y, tz, a, bLen, bWid, droop, tint)
                        }
                    }
                }
                kind < 0.36f -> {
                    // Graceful curved coconut palm with ringed trunk, coconuts, & 11 feathered arched fronds
                    val h = (4.9f + rng.nextFloat() * 1.5f) * sc
                    val leanX = (rng.nextFloat() - 0.5f) * 1.1f * sc
                    val leanZ = (rng.nextFloat() - 0.5f) * 1.1f * sc
                    var prev = Vec3f(tx, 0f, tz)
                    for (s in 1..4) {
                        val u = s / 4f
                        val curve = u * u
                        val nxt = Vec3f(tx + leanX * curve, h * u, tz + leanZ * curve)
                        barkB.segment(prev, nxt, (0.21f - u * 0.085f) * sc, 7, 0x9C866D, caps = s == 4)
                        prev = nxt
                    }
                    // Small cluster of coconuts under crown
                    for (cn in 0 until 3) {
                        val ca = cn * 2.09f + treeCount
                        matteB.sphere(0.14f * sc, prev.x + cos(ca) * 0.16f * sc, prev.y - 0.16f * sc, prev.z + sin(ca) * 0.16f * sc, rings = 5, sectors = 6, rgb = 0x5B6E2A)
                    }
                    val fronds = 11
                    for (k in 0 until fronds) {
                        val a = k * (2f * PI.toFloat() / fronds) + treeCount * 0.45f
                        val isUpper = k % 3 == 0
                        val len = (if (isUpper) 2.55f else 3.25f) * sc
                        val wid = (if (isUpper) 1.05f else 1.25f) * sc
                        val lift = (if (isUpper) 1.25f else 0.72f) * sc
                        val droop = (if (isUpper) 1.05f else 1.95f) * sc
                        val tint = if (isUpper) 0xE6F6D0 else 0xC8E4B6
                        palmLeafB.palmFrond(prev.x, prev.y, prev.z, a, len, wid, lift, droop, tint)
                    }
                }
                else -> {
                    // Branching broadleaf tree with furrowed bark limbs + multi-card alpha-cutout leafy crown
                    val th = (2.4f + rng.nextFloat() * 0.9f) * sc
                    val forkY = th * 0.74f
                    val colTint = when (treeCount % 4) {
                        0 -> 0xDDF2CC
                        1 -> 0xEEF8D4
                        2 -> 0xC4E2BC
                        else -> 0xE2F0BE
                    }
                    barkB.cylinder(0.15f * sc, 0.28f * sc, th, tx, th * 0.5f, tz, 7, 0x927860)
                    // 3 diverging structural main branches
                    for (br in 0 until 3) {
                        val ba = br * 2.094f + treeCount * 0.55f
                        val bEnd = Vec3f(tx + cos(ba) * 1.15f * sc, th + 1.05f * sc, tz + sin(ba) * 1.15f * sc)
                        barkB.segment(Vec3f(tx, forkY, tz), bEnd, 0.095f * sc, 5, 0x8A7058, caps = true)
                        // Outer leafy cluster cards anchored around each limb tip
                        for (cIdx in 0 until 4) {
                            val yaw = ba + cIdx * 1.57f + rng.nextFloat() * 0.45f
                            val pitch = -0.35f + rng.nextFloat() * 0.7f
                            val roll = (rng.nextFloat() - 0.5f) * 0.6f
                            val cw = (2.05f + rng.nextFloat() * 0.75f) * sc
                            leafB.foliageCard(
                                bEnd.x + cos(yaw) * 0.25f * sc,
                                bEnd.y + 0.35f * sc + (rng.nextFloat() - 0.3f) * 0.55f * sc,
                                bEnd.z + sin(yaw) * 0.25f * sc,
                                cw, cw * 0.92f,
                                yaw, pitch, roll,
                                bend = 0.35f, tintRgb = colTint, shadeBot = 0.56f
                            )
                        }
                    }
                    // Central upper crown cards for lush top silhouette
                    for (top in 0 until 4) {
                        val yaw = top * 0.785f + treeCount * 0.37f
                        val cw = (2.45f + rng.nextFloat() * 0.65f) * sc
                        leafB.foliageCard(
                            tx + (rng.nextFloat() - 0.5f) * 0.45f * sc,
                            th + 1.95f * sc,
                            tz + (rng.nextFloat() - 0.5f) * 0.45f * sc,
                            cw, cw * 0.88f,
                            yaw, -0.55f + rng.nextFloat() * 0.35f, (rng.nextFloat() - 0.5f) * 0.4f,
                            bend = 0.32f, tintRgb = colTint, shadeBot = 0.66f
                        )
                    }
                }
            }
            treeCount++
        }

        // Manicured ornamental hedges framing Kantor & Gate entrance (solid core + leafy alpha sprigs)
        listOf(-9f to 36.2f, -6.5f to 36.2f, -1.5f to 36.2f, 1f to 36.2f, -11.5f to 24.5f, 3.5f to 24.5f).forEach { (hx, hz) ->
            concB.box(2.1f, 0.36f, 0.85f, hx, 0.18f, hz, 0xC8C6BE)
            matteB.box(1.85f, 0.46f, 0.62f, hx, 0.52f, hz, 0x264B20)
            for (k in -1..1) {
                leafB.foliageCard(hx + k * 0.62f, 0.62f, hz + 0.30f, 0.95f, 0.75f, 0f, -0.15f, 0f, 0.2f, 0xCBE8BA, 0.65f)
                leafB.foliageCard(hx + k * 0.62f, 0.62f, hz - 0.30f, 0.95f, 0.75f, PI.toFloat(), -0.15f, 0f, 0.2f, 0xCBE8BA, 0.65f)
            }
        }

        // Detailed Stainless Steel Tank builder (stepped base, weld rings, domed roof, hatch, breather, sight gauge, caged ladder, railing)
        fun buildTank(cx: Float, cz: Float, r: Float, h: Float, railing: Boolean, solid: Boolean) {
            concB.cylinder(r + 0.42f, r + 0.48f, 0.28f, cx, 0.14f, cz, 32, 0xDAD8D0)
            concB.cylinder(r + 0.16f, r + 0.18f, 0.18f, cx, 0.32f, cz, 32, 0xC6C4BC)
            if (solid) {
                steelB.cylinder(r, r, h, cx, 0.4f + h * 0.5f, cz, 36, 0xE2E7EC)
                // Conical standing-seam roof
                roofB.cylinder(r * 0.16f, r + 0.12f, 0.62f, cx, 0.4f + h + 0.31f, cz, 36, 0xD2D9E0)
                // Top manway hatch + breather vent goose-neck
                steelB.cylinder(0.32f, 0.32f, 0.28f, cx + r * 0.35f, 0.4f + h + 0.45f, cz, 14, 0xB8C2CC)
                steelB.cylinder(0.18f, 0.18f, 0.52f, cx, 0.4f + h + 0.82f, cz, 12, 0xAAB4C0)
                steelB.torus(0.14f, 0.04f, cx + 0.14f, 0.4f + h + 1.06f, cz, 12, 6, 0x9AA4B0, axis = 'z')
                // Circumferential stiffener weld bands
                var ry = 1.0f
                while (ry < h) {
                    steelB.torus(r + 0.025f, 0.032f, cx, 0.4f + ry, cz, 36, 6, 0xB4BDC7)
                    ry += 1.15f
                }
                // Level sight-glass gauge pipe on front side
                val gx = cx + r + 0.12f
                steelB.cylinder(0.045f, 0.045f, h - 0.6f, gx, 0.4f + h * 0.5f, cz, 8, 0x2F86EE)
                steelB.box(0.24f, 0.06f, 0.06f, gx - 0.08f, 0.8f, cz, 0x30353D)
                steelB.box(0.24f, 0.06f, 0.06f, gx - 0.08f, h, cz, 0x30353D)
                // Full yellow caged safety ladder
                val la = 2.35f
                steelB.cagedLadder(cx + cos(la) * (r + 0.2f), cz + sin(la) * (r + 0.2f), la, 0.1f, 0.4f + h + 0.72f, withCage = h >= 3.2f, rgb = 0xE8B21C)
            } else {
                steelB.cylinder(r, r, h, cx, 0.4f + h * 0.5f, cz, 28, 0xCDD6DF)
                bWaterB.disc(r - 0.09f, cx, 0.4f + h * 0.88f, cz, 28, 0x2A7E9E)
            }
            steelB.torus(r + 0.03f, 0.065f, cx, 0.4f + h, cz, 36, 6, 0xB4BDC7)
            if (railing) matteB.railingCircle(cx, cz, r - 0.06f, 0.4f + h, 24, 0xE8B21C)
        }

        // Detailed Concrete Basin builder (buttresses, coping ledge, handrails, weir gate, stairs, life buoy)
        fun buildBasin(cx: Float, cz: Float, w: Float, d: Float, h: Float, waterHex: Int, withStairs: Boolean = true) {
            concB.box(w + 0.2f, 0.14f, d + 0.2f, cx, 0.07f, cz, 0xC6C4BC, tile = 3f)
            concB.box(w, h, 0.34f, cx, h * 0.5f, cz - d * 0.5f + 0.17f, 0xD4D2CA, tile = 3f)
            concB.box(w, h, 0.34f, cx, h * 0.5f, cz + d * 0.5f - 0.17f, 0xD4D2CA, tile = 3f)
            concB.box(0.34f, h, d - 0.68f, cx - w * 0.5f + 0.17f, h * 0.5f, cz, 0xD4D2CA, tile = 3f)
            concB.box(0.34f, h, d - 0.68f, cx + w * 0.5f - 0.17f, h * 0.5f, cz, 0xD4D2CA, tile = 3f)
            // Exterior structural buttress ribs
            val nb = (w / 2.2f).toInt().coerceAtLeast(2)
            for (i in 0..nb) {
                val bx = cx - w * 0.46f + i * (w * 0.92f) / nb
                concB.box(0.24f, h * 0.9f, 0.22f, bx, h * 0.45f, cz + d * 0.5f + 0.08f, 0xBFBDB5)
                concB.box(0.24f, h * 0.9f, 0.22f, bx, h * 0.45f, cz - d * 0.5f - 0.08f, 0xBFBDB5)
            }
            // Top coping walkways
            concB.box(w + 0.24f, 0.12f, 0.52f, cx, h + 0.04f, cz - d * 0.5f + 0.17f, 0xE2E0D8, tile = 2f)
            concB.box(w + 0.24f, 0.12f, 0.52f, cx, h + 0.04f, cz + d * 0.5f - 0.17f, 0xE2E0D8, tile = 2f)
            // Back & side yellow safety handrails
            val n = (w / 1.4f).toInt().coerceAtLeast(2)
            for (i in 0..n) {
                val px = cx - w * 0.5f + 0.18f + i * (w - 0.36f) / n
                matteB.cylinder(0.026f, 0.026f, 0.78f, px, h + 0.44f, cz - d * 0.5f + 0.17f, 6, 0xE8B21C, caps = false)
            }
            matteB.box(w - 0.34f, 0.045f, 0.045f, cx, h + 0.82f, cz - d * 0.5f + 0.17f, 0xE8B21C)
            matteB.box(w - 0.34f, 0.032f, 0.032f, cx, h + 0.46f, cz - d * 0.5f + 0.17f, 0xE8B21C)
            // Red/white safety life-ring buoy hung on rail
            matteB.torus(0.24f, 0.06f, cx + w * 0.32f, h + 0.52f, cz - d * 0.5f + 0.34f, 14, 6, 0xD62839, axis = 'z')
            // Access stairs on side
            if (withStairs && w >= 4f) {
                steelB.stairFlight(
                    Vec3f(cx + w * 0.5f + 1.15f, 0.08f, cz - d * 0.3f),
                    Vec3f(cx + w * 0.5f + 0.12f, h + 0.06f, cz - d * 0.3f),
                    width = 0.65f, steps = 5
                )
            }
            bWaterB.planeXZ(w - 0.68f, d - 0.68f, cx, h * 0.76f, cz, waterHex, uRep = (w / 3f), vRep = (d / 3f))
        }

        // Detailed Clarifier builder (support piers, launder weir trough, center column, handrails)
        fun buildClarifierStatic(cx: Float, cz: Float, r: Float, waterHex: Int) {
            concB.cylinder(r + 0.35f, r + 0.4f, 0.2f, cx, 0.1f, cz, 36, 0xD2D0C8)
            steelB.cylinder(r, r, 1.3f, cx, 3.0f, cz, 36, 0xC4CCD4)
            steelB.cylinder(r, r * 0.16f, 1.55f, cx, 1.6f, cz, 36, 0xAAB3BE)
            bWaterB.disc(r - 0.06f, cx, 3.66f, cz, 36, waterHex)
            listOf(0f, 60f, 120f, 180f, 240f, 300f).forEach { deg ->
                val a = deg * (PI.toFloat() / 180f)
                matteB.cylinder(0.09f, 0.11f, 1.25f, cx + cos(a) * r * 0.74f, 0.65f, cz + sin(a) * r * 0.74f, 8, 0x30363F)
            }
            steelB.torus(r + 0.04f, 0.08f, cx, 3.64f, cz, 36, 6, 0xB8C2CC)
            steelB.torus(r - 0.24f, 0.055f, cx, 3.44f, cz, 36, 6, 0xB8C2CC)
            matteB.railingCircle(cx, cz, r + 0.05f, 3.66f, 26, 0xE8B21C)
            // Center drive column & feedwell
            matteB.cylinder(0.24f, 0.28f, 1.2f, cx, 3.98f, cz, 12, 0x30363F)
            steelB.cylinder(0.5f, 0.5f, 0.65f, cx, 3.35f, cz, 16, 0x8F9AA6)
            // Vertical ladder to bridge deck
            steelB.cagedLadder(cx - r - 0.18f, cz, PI.toFloat(), 0.15f, 3.85f, withCage = true, rgb = 0xE8B21C)
        }

        fun buildClarifierArm(r: Float): GlMesh {
            val b = MeshBuilder()
            b.box(r * 2f - 0.08f, 0.14f, 0.52f, 0f, 0f, 0f, 0x353D47)
            // Walkway deck grating
            b.box(r * 2f - 0.16f, 0.04f, 0.44f, 0f, 0.08f, 0f, 0x626C78)
            listOf(-0.24f, 0.24f).forEach { dz ->
                b.box(r * 2f - 0.08f, 0.04f, 0.04f, 0f, 0.56f, dz, 0xE8B21C)
                b.box(r * 2f - 0.08f, 0.025f, 0.025f, 0f, 0.32f, dz, 0xE8B21C)
                for (i in -3..3) {
                    b.cylinder(0.022f, 0.022f, 0.56f, i * r * 0.3f, 0.28f, dz, 6, 0xE8B21C, caps = false)
                }
            }
            // Drive gearbox motor on center
            b.cylinder(0.28f, 0.28f, 0.38f, 0f, 0.25f, 0f, 14, 0x1D5FB4)
            // Underwater scraper arms
            b.box(0.09f, 0.85f, 0.54f, r * 0.55f, -0.42f, 0f, 0x30353D)
            b.box(0.09f, 0.85f, 0.54f, -r * 0.55f, -0.42f, 0f, 0x30353D)
            return b.build()
        }

        // Detailed Horizontal Pump builder (plinth, anchor bolts, skid, flanged reducer, gate valve, gauge, ribbed motor, fan)
        val pumpHandles = mutableListOf<Pump3DHandle>()
        fun buildHPump(key: String, x: Float, z: Float) {
            pumpStaticB.box(3.55f, 0.16f, 1.38f, x + 0.9f, 0.14f, z, 0xCAC8C0)
            pumpStaticB.box(3.2f, 0.12f, 0.96f, x + 0.9f, 0.25f, z, 0x28303A)
            pumpStaticB.box(0.48f, 0.26f, 0.58f, x, 0.36f, z, 0x30363F)
            pumpStaticB.box(1.06f, 0.2f, 0.64f, x + 1.35f, 0.36f, z, 0x30363F)
            pumpStaticB.cylinder(0.29f, 0.29f, 0.1f, x - 0.54f, 0.78f, z, 14, 0xB9C2CA, axis = 'x')
            pumpStaticB.cylinder(0.26f, 0.26f, 0.09f, x, 1.66f, z, 14, 0xB9C2CA)
            pumpStaticB.cylinder(0.12f, 0.12f, 0.45f, x + 0.45f, 0.78f, z, 10, 0xB9C2CA, axis = 'x')
            pumpStaticB.box(0.38f, 0.38f, 0.46f, x + 0.45f, 0.8f, z, 0xE8B21C)
            pumpStaticB.cylinder(0.46f, 0.46f, 0.11f, x + 0.68f, 0.78f, z, 16, 0x2D343E, axis = 'x')
            pumpStaticB.cylinder(0.46f, 0.46f, 0.11f, x + 2.02f, 0.78f, z, 16, 0x2D343E, axis = 'x')
            pumpStaticB.box(0.44f, 0.26f, 0.4f, x + 1.32f, 1.3f, z, 0x2D343E)
            // Pressure gauge stem & white dial
            pumpStaticB.cylinder(0.025f, 0.025f, 0.36f, x + 0.12f, 1.56f, z + 0.26f, 8, 0xB9C2CA)
            pumpStaticB.cylinder(0.11f, 0.11f, 0.05f, x + 0.12f, 1.76f, z + 0.26f, 12, 0xF4F6F8, axis = 'z')
            // Red flanged gate valve handwheel
            pumpStaticB.torus(0.22f, 0.032f, x, 1.44f, z + 0.44f, 14, 6, 0xC62828, axis = 'z')

            // Dynamic tinted motor + cooling fins
            val mb = MeshBuilder()
            mb.cylinder(0.52f, 0.52f, 0.38f, x, 0.78f, z, 18, 0xFFFFFF, axis = 'x')
            mb.torus(0.45f, 0.14f, x, 0.78f, z, 18, 6, 0xFFFFFF, axis = 'x')
            mb.cylinder(0.18f, 0.18f, 0.38f, x - 0.36f, 0.78f, z, 10, 0xFFFFFF, axis = 'x')
            mb.cylinder(0.17f, 0.17f, 0.62f, x, 1.33f, z, 10, 0xFFFFFF)
            mb.cylinder(0.41f, 0.41f, 1.34f, x + 1.35f, 0.78f, z, 18, 0xFFFFFF, axis = 'x')
            for (i in 0 until 12) {
                val a = i * (2f * PI.toFloat() / 12f)
                mb.box(1.08f, 0.05f, 0.075f, x + 1.33f, 0.78f + sin(a) * 0.44f, z + cos(a) * 0.44f, 0xFFFFFF)
            }

            val fb = MeshBuilder()
            fb.cylinder(0.11f, 0.11f, 0.14f, 0f, 0f, 0f, 10, 0x30353D, axis = 'x')
            for (i in 0 until 6) {
                val a = i * (PI.toFloat() / 3f)
                fb.segment(Vec3f(0f, -sin(a) * 0.38f, -cos(a) * 0.38f), Vec3f(0f, sin(a) * 0.38f, cos(a) * 0.38f), 0.048f, 6, 0xD8DEE6, caps = true)
            }

            pumpHandles.add(
                Pump3DHandle(
                    key = key,
                    focus = Vec3f(x + 0.9f, 1.0f, z),
                    motorMesh = mb.build(),
                    fanMesh = fb.build(),
                    fanPivot = Vec3f(x + 2.24f, 0.78f, z),
                    lampPos = Vec3f(x + 1.32f, 1.6f, z),
                    ledGreenPos = null,
                    ledRedPos = null,
                    isWell = false
                )
            )
        }

        // 3. AREA SUMUR (SUM1..SUM4) with checker-plate half deck & detailed outdoor panel cabinets
        val sumX = listOf(-10f, -6.6f, -3.2f, 0.2f)
        sumX.forEachIndexed { idx, x ->
            val key = "SUM${idx + 1}"
            val z = -3f
            concB.box(2.5f, 1.24f, 0.32f, x, 0.62f, z - 1.08f, 0xD4D2CA, tile = 2f)
            concB.box(2.5f, 1.24f, 0.32f, x, 0.62f, z + 1.08f, 0xD4D2CA, tile = 2f)
            concB.box(0.32f, 1.24f, 1.84f, x - 1.08f, 0.62f, z, 0xD4D2CA, tile = 2f)
            concB.box(0.32f, 1.24f, 1.84f, x + 1.08f, 0.62f, z, 0xD4D2CA, tile = 2f)
            bWaterB.planeXZ(1.86f, 1.86f, x, 0.56f, z, 0x297B9A)
            steelB.box(0.75f, 0.06f, 1.86f, x - 0.55f, 1.25f, z, 0x7A8490)
            steelB.torus(0.3f, 0.045f, x, 1.72f, z, 16, 6, 0xB9C2CA)
            for (k in 0 until 3) {
                steelB.cylinder(0.4f, 0.4f, 0.055f, x, 0.58f + k * 0.35f, z, 16, 0xB9C2CA)
            }
            // Outdoor electrical control panel cabinet with rain hood
            steelB.box(0.68f, 1.38f, 0.44f, x + 1.78f, 0.69f, z, 0x9CA6B0)
            steelB.box(0.76f, 0.08f, 0.58f, x + 1.78f, 1.41f, z + 0.05f, 0x78828E)
            matteB.box(0.54f, 0.5f, 0.03f, x + 1.78f, 0.98f, z + 0.225f, 0x28303A)
            matteB.box(0.18f, 0.16f, 0.03f, x + 1.78f, 1.05f, z + 0.235f, 0xE8B21C)

            val mb = MeshBuilder().cylinder(0.35f, 0.35f, 1.26f, x, 0.88f, z, 16, 0xFFFFFF)
            pumpHandles.add(
                Pump3DHandle(
                    key = key,
                    focus = Vec3f(x, 1.0f, z),
                    motorMesh = mb.build(),
                    fanMesh = null,
                    fanPivot = null,
                    lampPos = Vec3f(x, 2.15f, z),
                    ledGreenPos = Vec3f(x + 1.66f, 0.56f, z + 0.23f),
                    ledRedPos = Vec3f(x + 1.90f, 0.56f, z + 0.23f),
                    isWell = true
                )
            )
        }

        // 4. DISTRIBUSI & WTP UV
        buildTank(6f, -3f, 2.45f, 5.2f, railing = true, solid = true)
        buildHPump("DIS1", 10.5f, -5.2f)
        buildHPump("DIS2", 10.5f, -0.8f)

        buildTank(-6f, 9f, 1.95f, 3.8f, railing = true, solid = true)
        buildHPump("UV1", -1.2f, 7.6f)
        buildHPump("UV2", -1.2f, 10.4f)

        // Detailed Filter UV vessel with frame skid
        concB.cylinder(1.05f, 1.1f, 0.2f, 6f, 0.1f, 9f, 20, 0xD2D0C8)
        steelB.cylinder(0.78f, 0.78f, 2.5f, 6f, 1.42f, 9f, 24, 0xCBD3DC)
        steelB.sphere(0.78f, 6f, 2.68f, 9f, sy = 0.85f, rings = 10, sectors = 16, rgb = 0xCBD3DC)
        steelB.torus(0.8f, 0.045f, 6f, 0.75f, 9f, 24, 6, 0x9AA5B1)
        steelB.torus(0.8f, 0.045f, 6f, 2.45f, 9f, 24, 6, 0x9AA5B1)
        val uvPanel = MeshBuilder().box(0.56f, 1.48f, 0.09f, 6f, 1.46f, 9.79f, 0x6C63FF).build()

        // 5. AREA WWT
        buildBasin(-9f, Z1, 4.3f, 3.3f, 1.55f, 0x6B5A3A)
        steelB.box(0.74f, 1.38f, 0.44f, -9f, 0.69f, Z1 - 2.55f, 0x9CA6B0)
        steelB.box(0.82f, 0.08f, 0.56f, -9f, 1.41f, Z1 - 2.55f, 0x7A8490)
        matteB.box(0.54f, 0.52f, 0.03f, -9f, 0.98f, Z1 - 2.33f, 0x2A323C)
        buildHPump("INF1", -3.8f, Z1 - 1.6f)
        buildHPump("INF2", -3.8f, Z1 + 1.6f)

        // Detailed Rotary Screen with hopper chute, wheeled sludge bin, & operator platform
        matteB.box(0.28f, 0.92f, 1.85f, 1.85f, 0.46f, Z1, 0x2E353E)
        matteB.box(0.28f, 0.92f, 1.85f, 4.15f, 0.46f, Z1, 0x2E353E)
        steelB.box(1.1f, 0.72f, 1.2f, 1.55f, 1.95f, Z1, 0xB8C2CC) // feed hopper
        matteB.box(1.25f, 0.68f, 0.95f, 3.0f, 0.42f, Z1 + 1.15f, 0x3D6E48) // sludge skip bin
        matteB.box(1.28f, 0.08f, 0.98f, 3.0f, 0.78f, Z1 + 1.15f, 0x2A4F33)
        val rotB = MeshBuilder()
        rotB.cylinder(0.92f, 0.92f, 3.05f, 0f, 0f, 0f, 24, 0xC4CCD4, axis = 'x')
        for (i in 0 until 10) {
            val a = i * (2f * PI.toFloat() / 10f)
            rotB.segment(Vec3f(-1.54f, sin(a) * 0.96f, cos(a) * 0.96f), Vec3f(1.54f, sin(a) * 0.96f, cos(a) * 0.96f), 0.04f, 6, 0x30363F)
        }
        listOf(-1.46f, -0.5f, 0.5f, 1.46f).forEach { dx ->
            rotB.torus(0.96f, 0.048f, dx, 0f, 0f, 26, 6, 0xDCE2E8, axis = 'x')
        }
        val rotaryDrum = rotB.build()

        buildClarifierStatic(7.5f, Z1, 1.95f, 0x6B5A3A)
        val clarArm1 = buildClarifierArm(1.95f)
        buildBasin(12f, Z1, 3.2f, 4.3f, 1.85f, 0x6B5A3A, withStairs = false)
        buildHPump("PIT1", 15.5f, Z1 - 1.6f)
        buildHPump("PIT2", 15.5f, Z1 + 1.6f)
        buildBasin(22f, Z1, 4.4f, 3.4f, 1.55f, 0x6B5A3A)

        // Biological aeration basin with overhead air blower manifold & drop pipes
        buildBasin(-5f, Z2, 10.2f, 5.2f, 1.65f, 0x5A3F22)
        steelB.segment(Vec3f(-9.4f, 2.05f, Z2 - 2.35f), Vec3f(-0.6f, 2.05f, Z2 - 2.35f), 0.11f, 10, 0x9CA8B4, caps = true)
        for (i in 0 until 5) {
            val ax = -8.6f + i * 1.8f
            steelB.segment(Vec3f(ax, 2.05f, Z2 - 2.35f), Vec3f(ax, 1.1f, Z2 - 1.2f), 0.055f, 8, 0xC6D0DA, caps = true)
            steelB.segment(Vec3f(ax, 1.95f, Z2 - 1.2f), Vec3f(ax, 1.1f, Z2 + 1.2f), 0.045f, 8, 0xC6D0DA, caps = true)
        }
        val bubbles = mutableListOf<Vec3f>()
        for (i in 0 until 42) {
            val bx = -8.7f + (i % 5) * 1.8f + (rng.nextFloat() - 0.5f) * 1.2f
            val bz = Z2 + (if (i % 2 == 0) 1.0f else -1.0f) + (rng.nextFloat() - 0.5f) * 0.95f
            bubbles.add(Vec3f(bx, 1.32f + rng.nextFloat() * 0.14f, bz))
        }

        buildClarifierStatic(7f, Z2, 2.35f, 0x4C6650)
        val clarArm2 = buildClarifierArm(2.35f)
        buildTank(12.5f, Z2, 1.15f, 2.8f, railing = false, solid = false)
        concB.box(2.3f, 1.05f, 1.7f, 17.2f, 0.52f, Z2, 0xCAC8C0, tile = 2f)

        // RAS pumps
        buildHPump("SEC1", 1.5f, -12.2f + WD)
        buildHPump("SEC2", 1.5f, -10.2f + WD)

        // ============================================================
        // 6. HERO ARCHITECTURE: PT INDOFOOD FORTUNA MAKMUR FACTORY
        // ============================================================
        val indX = -22.5f
        val indZ = Z1
        // Concrete dado plinth
        concB.box(9.6f, 0.95f, 7.0f, indX, 0.47f, indZ, 0xB8B6AE, tile = 2.5f)
        // Corrugated main hall
        wallB.box(9.4f, 4.4f, 6.8f, indX, 3.05f, indZ, 0xECE8DE, tile = 2.2f)
        // Corporate blue & red horizontal trim bands
        matteB.box(9.52f, 0.55f, 6.92f, indX, 4.65f, indZ, 0x0B4FB3)
        matteB.box(9.55f, 0.14f, 6.95f, indX, 4.31f, indZ, 0xD1232A)
        // Exterior steel I-beam pilasters dividing bays
        listOf(-4.5f, -2.25f, 0f, 2.25f, 4.5f).forEach { px ->
            steelB.box(0.22f, 5.2f, 7.02f, indX + px, 2.6f, indZ, 0x4A5568)
        }
        // Standing-seam pitched gable roof + ridge monitor louver skylight
        roofB.gableRoof(9.5f, 6.9f, rise = 1.65f, cx = indX, yBase = 5.25f, cz = indZ, roofRgb = 0x3D4B5E, gableRgb = 0xE6E2D6, overhangX = 0.45f, overhangZ = 0.48f, tile = 2.4f)
        roofB.box(6.2f, 0.55f, 1.35f, indX, 6.95f, indZ, 0x4D5B6E, tile = 2f)
        winB.box(5.9f, 0.34f, 1.42f, indX, 6.95f, indZ, 0xFFFFFF)

        // Glowing corporate signboard facing front (+Z)
        signIndofoodB.signQuad(6.2f, 1.08f, indX, 4.65f, indZ + 3.52f, 0f, 1f)

        // Two roll-up loading dock doors with overhanging corrugated canopies + safety bollards
        listOf(-2.5f, 2.5f).forEach { dx ->
            steelB.box(2.15f, 2.65f, 0.12f, indX + dx, 1.38f, indZ + 3.44f, 0x8F9BA8)
            roofB.box(2.65f, 0.12f, 1.25f, indX + dx, 2.86f, indZ + 4.0f, 0x0B4FB3)
            bollard(indX + dx - 1.2f, indZ + 3.95f)
            bollard(indX + dx + 1.2f, indZ + 3.95f)
        }
        // Upper bay factory windows with mullions
        listOf(-3.4f, -1.1f, 1.1f, 3.4f).forEach { wx ->
            winB.box(1.1f, 0.85f, 0.08f, indX + wx, 3.45f, indZ + 3.44f, 0xFFFFFF)
            winB.box(1.1f, 0.85f, 0.08f, indX + wx, 3.45f, indZ - 3.44f, 0xFFFFFF)
        }
        // Rooftop HVAC chiller units + exhaust ducts
        listOf(-2.4f, 2.4f).forEach { hx ->
            steelB.box(1.35f, 0.62f, 1.1f, indX + hx, 6.08f, indZ + 1.75f, 0x9CA6B0)
            matteB.cylinder(0.32f, 0.32f, 0.12f, indX + hx, 6.42f, indZ + 1.75f, 12, 0x2B313A)
        }
        // Tall industrial smokestack chimney with red/white aviation warning stripes + ladder
        val chX = indX - 3.3f; val chZ = indZ - 1.9f
        steelB.cylinder(0.42f, 0.56f, 3.0f, chX, 6.7f, chZ, 16, 0xCBD2D9)
        matteB.cylinder(0.40f, 0.43f, 0.95f, chX, 8.65f, chZ, 16, 0xD1232A)
        matteB.cylinder(0.38f, 0.40f, 0.95f, chX, 9.6f, chZ, 16, 0xF4F4EE)
        matteB.cylinder(0.36f, 0.38f, 0.72f, chX, 10.42f, chZ, 16, 0xD1232A)
        steelB.torus(0.45f, 0.04f, chX, 9.8f, chZ, 16, 6, 0x30363F)
        steelB.cagedLadder(chX + 0.52f, chZ, 0f, 5.2f, 10.2f, withCage = true, rgb = 0xE8B21C)
        val chimneyTop = Vec3f(chX, 10.85f, chZ)

        // Twin tall grain/flour silos with conical roofs, bands, caged ladders & overhead pipebridge
        listOf(-1.65f, 1.65f).forEach { sz ->
            val sx = indX - 6.3f; val sy = Z1 + sz
            concB.cylinder(1.32f, 1.38f, 0.45f, sx, 0.22f, sy, 20, 0xC8C6BE)
            steelB.cylinder(1.12f, 1.12f, 5.6f, sx, 3.2f, sy, 24, 0xE2E7EC)
            roofB.cylinder(0.16f, 1.22f, 0.95f, sx, 6.48f, sy, 24, 0xD0D8E0)
            matteB.torus(1.15f, 0.05f, sx, 5.95f, sy, 24, 6, 0x0B4FB3)
            matteB.torus(1.15f, 0.04f, sx, 3.8f, sy, 24, 6, 0x9CA6B0)
            matteB.railingCircle(sx, sy, 1.05f, 6.0f, 16, 0xE8B21C)
        }
        // Overhead steel bridge connecting silos to main factory
        steelB.box(3.4f, 0.16f, 1.0f, indX - 4.7f, 5.9f, indZ, 0x5B6674)
        matteB.box(3.4f, 0.04f, 0.04f, indX - 4.7f, 6.6f, indZ + 0.48f, 0xE8B21C)
        matteB.box(3.4f, 0.04f, 0.04f, indX - 4.7f, 6.6f, indZ - 0.48f, 0xE8B21C)

        // ============================================================
        // 7. SUPPORTING BUILDINGS (Kantor, Parkiran, Satpam, Panel, Chemical)
        // ============================================================
        // Kantor Operasional (2-story architectural modern office)
        val kx = -4f; val kz = 29f
        concB.box(14.2f, 0.35f, 8.2f, kx, 0.17f, kz, 0xC8C6BE, tile = 3f)
        plasterB.box(13.6f, 5.8f, 7.2f, kx, 3.15f, kz, 0xF0EDE4, tile = 3f)
        // Mid-floor slab cornice + upper corporate parapet band
        concB.box(13.9f, 0.24f, 7.5f, kx, 3.0f, kz, 0xD2D4D8, tile = 3f)
        matteB.box(13.78f, 0.48f, 7.38f, kx, 5.85f, kz, 0x0B4FB3)
        roofB.box(14.0f, 0.28f, 7.6f, kx, 6.18f, kz, 0x434E5D, tile = 3f)
        // Architectural vertical fins along facade
        listOf(-6.2f, -4.1f, -2.1f, 2.1f, 4.1f, 6.2f).forEach { fxOff ->
            concB.box(0.24f, 5.8f, 0.38f, kx + fxOff, 3.15f, kz + 3.68f, 0xE2E0D8)
        }
        // Glass curtain windows both floors front & back
        listOf(1.65f, 4.35f).forEach { wy ->
            listOf(-5.15f, -3.1f, -1.2f, 1.2f, 3.1f, 5.15f).forEach { wx ->
                winB.box(1.35f, 1.25f, 0.09f, kx + wx, wy, kz + 3.64f, 0xFFFFFF)
                winB.box(1.35f, 1.25f, 0.09f, kx + wx, wy, kz - 3.64f, 0xFFFFFF)
            }
        }
        // Cantilevered glass entrance portico + steps + signage
        concB.box(3.8f, 0.18f, 1.8f, kx, 0.26f, kz + 4.3f, 0xC8C6BE)
        winB.box(2.1f, 2.45f, 0.1f, kx, 1.48f, kz + 3.66f, 0xFFFFFF)
        roofB.box(3.6f, 0.18f, 1.85f, kx, 2.86f, kz + 4.42f, 0x3A4554)
        steelB.cylinder(0.09f, 0.09f, 2.65f, kx - 1.55f, 1.52f, kz + 5.18f, 10, 0xC6CDD4)
        steelB.cylinder(0.09f, 0.09f, 2.65f, kx + 1.55f, 1.52f, kz + 5.18f, 10, 0xC6CDD4)
        signKantorB.signQuad(4.8f, 0.88f, kx, 5.65f, kz + 3.74f, 0f, 1f)
        // Rooftop AC condensers + orange water tank (toren) + satellite dish
        listOf(-4.2f, -2.8f, 4.2f).forEach { ax ->
            steelB.box(0.85f, 0.65f, 0.55f, kx + ax, 6.62f, kz - 1.5f, 0xC8CFD6)
        }
        matteB.cylinder(0.68f, 0.68f, 1.35f, kx + 1.8f, 7.0f, kz - 1.5f, 16, 0xE67E22)
        steelB.box(1.4f, 0.12f, 1.4f, kx + 1.8f, 6.32f, kz - 1.5f, 0x4A5568)
        steelB.cylinder(0.05f, 0.05f, 1.1f, kx - 0.5f, 6.85f, kz + 1.0f, 8, 0x9CA6B0)
        steelB.disc(0.62f, kx - 0.5f, 7.45f, kz + 1.0f, 16, 0xE8ECEF)

        // Parkiran + 7 detailed cars (including operational white pickup truck)
        asphaltB.box(19.6f, 0.04f, 12.6f, 18f, 0.08f, 31f, 0x444850, tile = 4f)
        for (i in 0..7) {
            matteB.box(0.11f, 0.02f, 3.85f, 8.9f + i * 2.6f, 0.11f, 27f, 0xECEADE)
            matteB.box(0.11f, 0.02f, 3.85f, 8.9f + i * 2.6f, 0.11f, 35f, 0xECEADE)
        }
        // Covered steel carport awning over north row
        roofB.box(19.6f, 0.14f, 4.4f, 18f, 3.0f, 27f, 0x3D4C5E, tile = 3f)
        listOf(8.8f, 14.0f, 19.2f, 24.4f, 27.2f).forEach { px ->
            steelB.cylinder(0.08f, 0.08f, 2.95f, px, 1.5f, 25.2f, 8, 0x5B6674)
            steelB.cylinder(0.08f, 0.08f, 2.95f, px, 1.5f, 28.8f, 8, 0x5B6674)
        }
        listOf(
            Triple(10.2f, 27f, 0x1D5FB4), Triple(12.8f, 27f, 0xE2E6EB),
            Triple(18f, 27f, 0xC0392B), Triple(23.2f, 27f, 0x2C333D),
            Triple(15.4f, 35f, 0xE8B21C), Triple(20.6f, 35f, 0x27845B),
            Triple(25.8f, 35f, 0xF2F4F6)
        ).forEach { (cx, cz, col) ->
            matteB.box(1.74f, 0.58f, 3.35f, cx, 0.66f, cz, col)
            winB.box(1.56f, 0.58f, 1.65f, cx, 1.24f, cz - 0.18f, 0xFFFFFF)
            matteB.box(1.62f, 0.11f, 1.68f, cx, 1.58f, cz - 0.18f, col)
            matteB.box(0.32f, 0.14f, 0.08f, cx - 0.56f, 0.72f, cz + 1.68f, 0xFFF4D0)
            matteB.box(0.32f, 0.14f, 0.08f, cx + 0.56f, 0.72f, cz + 1.68f, 0xFFF4D0)
            listOf(-0.88f, 0.88f).forEach { dx ->
                listOf(-1.05f, 1.05f).forEach { dz ->
                    matteB.cylinder(0.37f, 0.37f, 0.24f, cx + dx, 0.41f, cz + dz, 12, 0x1B1D22, axis = 'x')
                    steelB.cylinder(0.2f, 0.2f, 0.26f, cx + dx, 0.41f, cz + dz, 10, 0xCBD2D9, axis = 'x')
                }
            }
        }

        // Pos Satpam + canopy spanning main entry road + animated barrier boom gate
        concB.box(4.0f, 0.25f, 4.0f, -23f, 0.12f, 38f, 0xC8C6BE)
        plasterB.box(3.5f, 2.8f, 3.5f, -23f, 1.6f, 38f, 0xF0EDE4, tile = 2f)
        matteB.box(3.6f, 0.35f, 3.6f, -23f, 2.82f, 38f, 0x0B4FB3)
        roofB.gableRoof(3.8f, 3.8f, rise = 0.85f, cx = -23f, yBase = 3.05f, cz = 38f, roofRgb = 0x3D4B5E, gableRgb = 0xF0EDE4, overhangX = 0.55f, overhangZ = 0.55f, tile = 2f)
        // Extended road gate canopy
        roofB.box(6.2f, 0.18f, 3.2f, -17.5f, 4.15f, 40f, 0x0B4FB3)
        steelB.cylinder(0.11f, 0.11f, 4.15f, -14.8f, 2.08f, 40f, 10, 0x3D4B5E)
        winB.box(2.35f, 1.18f, 0.09f, -23f, 1.95f, 39.78f, 0xFFFFFF)
        winB.box(0.09f, 1.18f, 2.35f, -21.22f, 1.95f, 38f, 0xFFFFFF)
        signSatpamB.signQuad(2.6f, 0.65f, -23f, 3.25f, 4.05f, 0f, 1f)
        // Traffic cones
        listOf(-19.2f to 42.2f, -14.8f to 42.2f, -19.2f to 37.8f).forEach { (cx, cz) ->
            matteB.cylinder(0.04f, 0.2f, 0.55f, cx, 0.28f, cz, 8, 0xF26419)
            matteB.cylinder(0.1f, 0.13f, 0.1f, cx, 0.36f, cz, 8, 0xF4F4EE)
        }
        // Barrier boom gate pedestal + animated boom arm
        matteB.box(0.38f, 1.25f, 0.38f, -19.2f, 0.62f, 43.6f, 0xE8B21C)
        matteB.box(0.32f, 1.0f, 0.32f, -14.8f, 0.5f, 43.6f, 0x30363F)
        val boomB = MeshBuilder()
        for (i in 0 until 7) {
            boomB.box(0.58f, 0.12f, 0.12f, 0.32f + i * 0.58f, 0f, 0f, if (i % 2 == 0) 0xD62839 else 0xF6F6F0)
        }
        val gateBoom = boomB.build()
        val gatePivot = Vec3f(-19.0f, 1.18f, 43.6f)

        // Ruang Panel Listrik (Switchgear building + external transformer + overhead cable rack)
        concB.box(7.8f, 0.35f, 5.8f, -27f, 0.17f, -9f, 0xC6C4BC, tile = 2.5f)
        wallB.box(7.2f, 3.6f, 5.2f, -27f, 2.05f, -9f, 0xECE8DE, tile = 2.2f)
        roofB.gableRoof(7.3f, 5.3f, rise = 1.05f, cx = -27f, yBase = 3.88f, cz = -9f, roofRgb = 0x434E5D, gableRgb = 0xECE8DE, overhangX = 0.4f, overhangZ = 0.4f, tile = 2.2f)
        matteB.box(7.3f, 0.35f, 5.3f, -27f, 3.55f, -9f, 0xE8B21C)
        listOf(-1.9f, -0.55f, 0.8f).forEach { dx ->
            steelB.box(1.12f, 2.3f, 0.1f, -27f + dx, 1.48f, -6.36f, 0x8F9AA6)
        }
        signPanelB.signQuad(3.2f, 0.78f, -27f, 3.25f, -6.32f, 0f, 1f)
        // External high-voltage transformer unit with cooling radiator fins & ceramic bushings
        steelB.box(1.55f, 1.65f, 1.15f, -22.2f, 0.92f, -9f, 0x525D6B)
        for (i in -2..2) {
            steelB.box(0.08f, 1.3f, 1.4f, -22.2f + i * 0.28f, 0.92f, -9f, 0x434D59)
            if (i in -1..1) {
                matteB.cylinder(0.07f, 0.1f, 0.55f, -22.2f + i * 0.4f, 2.02f, -9f, 8, 0x8C5230)
            }
        }
        bollard(-21.2f, -7.8f); bollard(-21.2f, -10.2f)

        // Gudang Chemical B3 (bund curb, canopy, double door, IBC caged totes, drums, safety shower)
        concB.box(8.2f, 0.38f, 6.8f, -29f, 0.19f, 11f, 0xC6C4BC, tile = 2.5f)
        wallB.box(7.6f, 3.9f, 6.1f, -29f, 2.25f, 11f, 0xECE8DE, tile = 2.2f)
        roofB.gableRoof(7.7f, 6.2f, rise = 1.15f, cx = -29f, yBase = 4.22f, cz = 11f, roofRgb = 0x1F6B54, gableRgb = 0xECE8DE, overhangX = 0.45f, overhangZ = 0.45f, tile = 2.2f)
        steelB.box(2.6f, 2.85f, 0.1f, -30.3f, 1.75f, 14.08f, 0x627080)
        roofB.box(3.2f, 0.14f, 1.25f, -30.3f, 3.22f, 14.62f, 0x1F6B54)
        signChemB.signQuad(3.4f, 0.84f, -27.5f, 3.65f, 14.12f, 0f, 1f)
        // Caged IBC chemical totes on wooden pallets
        listOf(-24.3f to 9.2f, -24.3f to 10.9f).forEach { (tx, tz) ->
            woodB.box(1.18f, 0.14f, 1.18f, tx, 0.14f, tz, 0x8F683A)
            matteB.box(1.04f, 1.05f, 1.04f, tx, 0.74f, tz, 0xECEFF2)
            steelB.box(1.08f, 0.04f, 1.08f, tx, 0.45f, tz, 0x9AA5B1)
            steelB.box(1.08f, 0.04f, 1.08f, tx, 0.82f, tz, 0x9AA5B1)
            steelB.box(1.08f, 0.04f, 1.08f, tx, 1.16f, tz, 0x9AA5B1)
            matteB.cylinder(0.18f, 0.18f, 0.08f, tx, 1.3f, tz, 10, 0x1D5FB4)
        }
        // Colored chemical drums on pallets
        woodB.box(1.6f, 0.12f, 3.2f, -24.2f, 0.14f, 13.8f, 0x8F683A)
        listOf(
            Triple(-24.2f, 12.8f, 0x0B5FD1), Triple(-24.2f, 14.1f, 0x2E8B57),
            Triple(-25.6f, 15.2f, 0xE8B21C), Triple(-27.0f, 15.2f, 0xE8B21C)
        ).forEach { (dx, dz, col) ->
            matteB.cylinder(0.52f, 0.52f, 1.28f, dx, 0.84f, dz, 16, col)
            matteB.torus(0.535f, 0.038f, dx, 1.16f, dz, 16, 5, 0x2A3038)
            matteB.torus(0.535f, 0.038f, dx, 0.52f, dz, 16, 5, 0x2A3038)
        }
        // Yellow emergency safety shower station
        matteB.cylinder(0.055f, 0.055f, 2.3f, -23.0f, 1.22f, 15.4f, 8, 0x22A559)
        matteB.cylinder(0.2f, 0.06f, 0.22f, -23.0f, 2.28f, 15.65f, 10, 0xE8B21C)

        // Flagpole monument plinth + subdivided dynamic cloth flag
        concB.cylinder(0.85f, 0.98f, 0.28f, -13.5f, 0.14f, -6f, 8, 0xDCDAD2)
        concB.cylinder(0.5f, 0.6f, 0.36f, -13.5f, 0.44f, -6f, 8, 0xC8C6BE)
        steelB.cylinder(0.055f, 0.095f, 7.6f, -13.5f, 3.8f, -6f, 10, 0xD2D8DE)
        matteB.sphere(0.16f, -13.5f, 7.68f, -6f, rings = 8, sectors = 10, rgb = 0xE8B21C)
        val flagRedMesh = MeshBuilder().clothFlag(2.2f, 0.68f, xStart = 0.05f, yCenter = 7.18f, z = 0f, rgb = 0xD1232A).build()
        val flagWhiteMesh = MeshBuilder().clothFlag(2.2f, 0.68f, xStart = 0.05f, yCenter = 6.50f, z = 0f, rgb = 0xF6F6F0).build()

        // 8. CURVED RIVER + WET BANKS + RIPRAP ROCKS + PALMS/BANANAS + ARCHED TIMBER BRIDGE + DOCK
        val rCenters = mutableListOf<Pair<Float, Float>>()
        var z = -68f
        while (z <= 52f) {
            rCenters.add(riverCenterX(z) to z)
            z += 2.2f
        }
        mudB.riverStrip(rCenters, 0.02f, 4.9f, 2.5f, 5.5f, 0x8A7656, 0x4E3F2E)
        rWaterB.riverStrip(rCenters, 0.07f, 3.65f, 2f, 5f, 0x2F788C, 0x113B52)
        foamB.riverStrip(rCenters, 0.09f, 3.55f, 1f, 2.5f, 0xFFFFFF, 0xFFFFFF, -1.07f, -0.82f)
        foamB.riverStrip(rCenters, 0.09f, 3.55f, 1f, 2.5f, 0xFFFFFF, 0xFFFFFF, 0.82f, 1.07f)

        repeat(56) {
            val p = rCenters[rng.nextInt(rCenters.size)]
            val side = if (rng.nextBoolean()) -1f else 1f
            val rx = p.first + side * (2.8f + rng.nextFloat() * 2.1f)
            val rs = 0.24f + rng.nextFloat() * 0.48f
            trunksB.sphere(rs, rx, rs * 0.18f, p.second, sy = 0.56f, sz = 0.85f, rings = 6, sectors = 8, rgb = 0x7A7D78, organicSeed = it * 1.9f)
        }

        // Lush tropical riverside plants with arched feathered fronds (no stick segments!)
        for (i in 0 until 18) {
            val pz = -54f + i * 6.0f
            if (abs(pz - 10f) < 4.5f) continue
            val side = if (i % 2 == 0) 1f else -1f
            val bx = riverCenterX(pz) + side * (5.4f + rng.nextFloat() * 1.7f)
            val bh = 1.65f + rng.nextFloat() * 0.65f
            barkB.cylinder(0.08f, 0.14f, bh, bx, bh * 0.5f, pz, 6, 0x6E8440)
            for (k in 0 until 7) {
                val a = k * (2f * PI.toFloat() / 7f) + i * 0.55f
                palmLeafB.palmFrond(bx, bh, pz, a, 1.95f, 0.92f, 0.72f, 1.15f, if (k % 2 == 0) 0xD8F2B8 else 0xBBE29E)
            }
        }

        // Arched wooden & steel pedestrian bridge with concrete abutments + warm bollard posts
        val brX = riverCenterX(10f)
        concB.box(1.2f, 0.9f, 2.4f, brX - 5.4f, 0.18f, 10f, 0xC6C4BC, tile = 2f)
        concB.box(1.2f, 0.9f, 2.4f, brX + 5.4f, 0.18f, 10f, 0xC6C4BC, tile = 2f)
        for (i in 0..22) {
            val u = i / 22f
            val bx = brX - 5.2f + u * 10.4f
            val by = 0.42f + sin(u * PI.toFloat()) * 0.98f
            woodB.box(0.46f, 0.14f, 2.05f, bx, by, 10f, 0xC6A278, tile = 2f)
            if (i % 4 == 0) {
                steelB.cylinder(0.065f, 0.065f, 0.92f, bx, by + 0.48f, 9.04f, 8, 0x3D4856)
                steelB.cylinder(0.065f, 0.065f, 0.92f, bx, by + 0.48f, 10.96f, 8, 0x3D4856)
            }
        }
        for (i in 0 until 22 step 4) {
            val u0 = i / 22f; val u1 = minOf(1f, (i + 4) / 22f)
            val x0 = brX - 5.2f + u0 * 10.4f; val y0 = 1.32f + sin(u0 * PI.toFloat()) * 0.98f
            val x1 = brX - 5.2f + u1 * 10.4f; val y1 = 1.32f + sin(u1 * PI.toFloat()) * 0.98f
            steelB.segment(Vec3f(x0, y0, 9.04f), Vec3f(x1, y1, 9.04f), 0.055f, 6, 0x3D4856, caps = true)
            steelB.segment(Vec3f(x0, y0, 10.96f), Vec3f(x1, y1, 10.96f), 0.055f, 6, 0x3D4856, caps = true)
            steelB.segment(Vec3f(x0, y0 - 0.36f, 9.04f), Vec3f(x1, y1 - 0.36f, 9.04f), 0.032f, 6, 0xE8B21C, caps = true)
            steelB.segment(Vec3f(x0, y0 - 0.36f, 10.96f), Vec3f(x1, y1 - 0.36f, 10.96f), 0.032f, 6, 0xE8B21C, caps = true)
        }

        // Angler wooden jetty
        val angX = riverCenterX(-6f) - 3.7f
        woodB.box(1.5f, 0.22f, 1.3f, angX, 0.28f, -6f, 0xC6A278, tile = 1.5f)
        trunksB.cylinder(0.08f, 0.08f, 0.9f, angX + 0.55f, 0.1f, -6.5f, 6, 0x5A4028)
        trunksB.cylinder(0.08f, 0.08f, 0.9f, angX + 0.55f, 0.1f, -5.5f, 6, 0x5A4028)

        // Concrete outfall headwall + flanged steel discharge pipe + dual-layer parabolic waterfall
        val outEdgeX = riverCenterX(Z2) - (3.45f + 0.5f * sin(Z2 / 9f))
        val outPipeTipX = outEdgeX + 0.38f
        val outPipeY = 0.92f
        val outLandX = outPipeTipX + 1.58f
        concB.box(0.75f, 1.72f, 2.65f, outEdgeX - 0.95f, 0.78f, Z2, 0xBAB8B0, tile = 2f)
        // Wing walls framing discharge apron
        concB.box(1.1f, 1.05f, 0.28f, outEdgeX - 0.32f, 0.45f, Z2 - 1.18f, 0xB2B0A8, tile = 2f)
        concB.box(1.1f, 1.05f, 0.28f, outEdgeX - 0.32f, 0.45f, Z2 + 1.18f, 0xB2B0A8, tile = 2f)
        // Protruding flanged steel effluent pipe lip
        steelB.cylinder(0.22f, 0.22f, 1.35f, outPipeTipX - 0.62f, outPipeY, Z2, 16, 0x5B6674, axis = 'x')
        steelB.torus(0.26f, 0.045f, outPipeTipX - 0.02f, outPipeY, Z2, 16, 6, 0x3D4652, axis = 'x')

        val outCore = MeshBuilder()
            .waterfallArc(outPipeTipX - 0.05f, outPipeY, Z2, reachX = 1.62f, endY = 0.02f, rStart = 0.17f, rEnd = 0.36f, segs = 16, sides = 14, rgb = 0xC6ECFF, vTile = 2.2f)
            .build()
        val outFoam = MeshBuilder()
            .waterfallArc(outPipeTipX - 0.02f, outPipeY + 0.02f, Z2, reachX = 1.66f, endY = 0.01f, rStart = 0.20f, rEnd = 0.48f, segs = 16, sides = 14, rgb = 0xFFFFFF, vTile = 3.0f)
            .build()
        val outSplash = MeshBuilder()
            .sphere(0.62f, 0f, 0f, 0f, sx = 1.25f, sy = 0.38f, sz = 1.45f, rings = 8, sectors = 14, rgb = 0xEAF8FF, organicSeed = 4.2f)
            .build()

        // 9. PROCESS PIPES + STRUCTURAL STEEL PIPE RACK PORTALS
        steelB.pipeRackPortal(6f, ZC, 1.4f, 0.9f, axisX = false)
        steelB.pipeRackPortal(14f, ZC, 1.4f, 0.9f, axisX = false)
        steelB.pipeRackPortal(-2f, ZC, 1.4f, 0.9f, axisX = false)
        steelB.pipeRackPortal(-6f, -3f, 1.2f, 2.25f, axisX = false)
        steelB.pipeRackPortal(0f, -3f, 1.2f, 2.25f, axisX = false)

        val flows = mutableListOf<FlowSegment>()
        fun addPipe(pts: List<Vec3f>, r: Float, isWaste: Boolean, activeFn: () -> Boolean) {
            val targetB = if (isWaste) pipeWasteB else pipeWB
            val rgb = if (isWaste) 0x56685A else 0x1D5FB4
            targetB.pipePolyline(pts, r, rgb)

            val coreB = MeshBuilder().pipePolyline(pts, r * 0.6f, 0x4CC2FF, withFlanges = false, withSupports = false)
            val cum = FloatArray(pts.size)
            for (i in 1 until pts.size) {
                cum[i] = cum[i - 1] + (pts[i] - pts[i - 1]).length()
            }
            flows.add(FlowSegment(pts, cum, cum.last().coerceAtLeast(0.1f), coreB.build(), activeFn))
        }

        val infOn = { isPumpOn("INF1") || isPumpOn("INF2") }
        val pitOn = { isPumpOn("PIT1") || isPumpOn("PIT2") }
        val secOn = { isPumpOn("SEC1") || isPumpOn("SEC2") }
        val sumOn = { listOf("SUM1", "SUM2", "SUM3", "SUM4").any(isPumpOn) }
        val disOn = { isPumpOn("DIS1") || isPumpOn("DIS2") }
        val uvOn = { isPumpOn("UV1") || isPumpOn("UV2") }

        sumX.forEachIndexed { idx, x ->
            val key = "SUM${idx + 1}"
            addPipe(listOf(Vec3f(x, 1.65f, -3f), Vec3f(x, 2.4f, -3f)), 0.11f, false) { isPumpOn(key) }
        }
        addPipe(listOf(Vec3f(-10f, 2.4f, -3f), Vec3f(3.6f, 2.4f, -3f)), 0.16f, false, sumOn)

        addPipe(listOf(Vec3f(8.4f, 0.78f, -3f), Vec3f(9.2f, 0.78f, -3f), Vec3f(9.2f, 0.78f, -5.2f), Vec3f(10.0f, 0.78f, -5.2f)), 0.15f, false) { isPumpOn("DIS1") }
        addPipe(listOf(Vec3f(8.4f, 0.78f, -3f), Vec3f(9.2f, 0.78f, -3f), Vec3f(9.2f, 0.78f, -0.8f), Vec3f(10.0f, 0.78f, -0.8f)), 0.15f, false) { isPumpOn("DIS2") }
        addPipe(listOf(Vec3f(10.5f, 1.68f, -5.2f), Vec3f(10.5f, 2.04f, -5.2f), Vec3f(14.2f, 2.04f, -5.2f)), 0.15f, false) { isPumpOn("DIS1") }
        addPipe(listOf(Vec3f(10.5f, 1.68f, -0.8f), Vec3f(10.5f, 2.04f, -0.8f), Vec3f(14.2f, 2.04f, -0.8f)), 0.15f, false) { isPumpOn("DIS2") }
        addPipe(listOf(Vec3f(14.2f, 2.04f, -5.8f), Vec3f(14.2f, 2.04f, -0.2f)), 0.15f, false, disOn)
        listOf(-5.8f, -3f, -0.2f).forEach { oz ->
            addPipe(listOf(Vec3f(14.2f, 2.04f, oz), Vec3f(16.5f, 2.04f, oz)), 0.15f, false, disOn)
        }

        addPipe(listOf(Vec3f(-9f, 0.78f, 9f), Vec3f(-7.9f, 0.78f, 9f)), 0.15f, false) { isPumpOn("SUM2") }
        addPipe(listOf(Vec3f(-4.1f, 0.78f, 9f), Vec3f(-3.2f, 0.78f, 9f), Vec3f(-3.2f, 0.78f, 7.6f), Vec3f(-1.7f, 0.78f, 7.6f)), 0.15f, false) { isPumpOn("UV1") }
        addPipe(listOf(Vec3f(-4.1f, 0.78f, 9f), Vec3f(-3.2f, 0.78f, 9f), Vec3f(-3.2f, 0.78f, 10.4f), Vec3f(-1.7f, 0.78f, 10.4f)), 0.15f, false) { isPumpOn("UV2") }
        addPipe(listOf(Vec3f(-1.2f, 1.68f, 7.6f), Vec3f(-1.2f, 2.04f, 7.6f), Vec3f(3.4f, 2.04f, 7.6f)), 0.15f, false) { isPumpOn("UV1") }
        addPipe(listOf(Vec3f(-1.2f, 1.68f, 10.4f), Vec3f(-1.2f, 2.04f, 10.4f), Vec3f(3.4f, 2.04f, 10.4f)), 0.15f, false) { isPumpOn("UV2") }
        addPipe(listOf(Vec3f(3.4f, 2.04f, 7.6f), Vec3f(3.4f, 2.04f, 10.4f)), 0.15f, false, uvOn)
        addPipe(listOf(Vec3f(3.4f, 2.04f, 9f), Vec3f(5.2f, 2.04f, 9f)), 0.15f, false, uvOn)
        addPipe(listOf(Vec3f(6.78f, 1.0f, 9f), Vec3f(9f, 1.0f, 9f), Vec3f(9f, 1.0f, 7.4f), Vec3f(11f, 1.0f, 7.4f)), 0.15f, false, uvOn)
        addPipe(listOf(Vec3f(9f, 1.0f, 9f), Vec3f(9f, 1.0f, 10.6f), Vec3f(11f, 1.0f, 10.6f)), 0.15f, false, uvOn)

        addPipe(listOf(Vec3f(-17.8f, 0.78f, Z1), Vec3f(-11.1f, 0.78f, Z1)), 0.15f, true, infOn)
        addPipe(listOf(Vec3f(-6.9f, 0.78f, Z1), Vec3f(-6.1f, 0.78f, Z1), Vec3f(-6.1f, 0.78f, Z1 - 1.6f), Vec3f(-4.3f, 0.78f, Z1 - 1.6f)), 0.15f, true) { isPumpOn("INF1") }
        addPipe(listOf(Vec3f(-6.9f, 0.78f, Z1), Vec3f(-6.1f, 0.78f, Z1), Vec3f(-6.1f, 0.78f, Z1 + 1.6f), Vec3f(-4.3f, 0.78f, Z1 + 1.6f)), 0.15f, true) { isPumpOn("INF2") }
        addPipe(listOf(Vec3f(-3.8f, 1.68f, Z1 - 1.6f), Vec3f(-3.8f, 2.04f, Z1 - 1.6f), Vec3f(-0.6f, 2.04f, Z1 - 1.6f)), 0.15f, true) { isPumpOn("INF1") }
        addPipe(listOf(Vec3f(-3.8f, 1.68f, Z1 + 1.6f), Vec3f(-3.8f, 2.04f, Z1 + 1.6f), Vec3f(-0.6f, 2.04f, Z1 + 1.6f)), 0.15f, true) { isPumpOn("INF2") }
        addPipe(listOf(Vec3f(-0.6f, 2.04f, Z1 - 1.6f), Vec3f(-0.6f, 2.04f, Z1 + 1.6f)), 0.15f, true, infOn)
        addPipe(listOf(Vec3f(-0.6f, 2.04f, Z1), Vec3f(1.5f, 2.04f, Z1)), 0.15f, true, infOn)
        addPipe(listOf(Vec3f(4.5f, 1.2f, Z1), Vec3f(4.5f, 0.52f, Z1), Vec3f(7.5f, 0.52f, Z1), Vec3f(7.5f, 0.96f, Z1)), 0.15f, true, infOn)
        addPipe(listOf(Vec3f(9.45f, 3.0f, Z1), Vec3f(10.2f, 3.0f, Z1), Vec3f(10.2f, 0.9f, Z1), Vec3f(10.6f, 0.9f, Z1)), 0.15f, true, infOn)
        addPipe(listOf(Vec3f(13.5f, 0.78f, Z1), Vec3f(14.2f, 0.78f, Z1), Vec3f(14.2f, 0.78f, Z1 - 1.6f), Vec3f(15f, 0.78f, Z1 - 1.6f)), 0.15f, true) { isPumpOn("PIT1") }
        addPipe(listOf(Vec3f(13.5f, 0.78f, Z1), Vec3f(14.2f, 0.78f, Z1), Vec3f(14.2f, 0.78f, Z1 + 1.6f), Vec3f(15f, 0.78f, Z1 + 1.6f)), 0.15f, true) { isPumpOn("PIT2") }
        addPipe(listOf(Vec3f(15.5f, 1.68f, Z1 - 1.6f), Vec3f(15.5f, 2.04f, Z1 - 1.6f), Vec3f(18.7f, 2.04f, Z1 - 1.6f)), 0.15f, true) { isPumpOn("PIT1") }
        addPipe(listOf(Vec3f(15.5f, 1.68f, Z1 + 1.6f), Vec3f(15.5f, 2.04f, Z1 + 1.6f), Vec3f(18.7f, 2.04f, Z1 + 1.6f)), 0.15f, true) { isPumpOn("PIT2") }
        addPipe(listOf(Vec3f(18.7f, 2.04f, Z1 - 1.6f), Vec3f(18.7f, 2.04f, Z1 + 1.6f)), 0.15f, true, pitOn)
        addPipe(listOf(Vec3f(18.7f, 2.04f, Z1), Vec3f(22f, 2.04f, Z1), Vec3f(22f, 1.2f, Z1)), 0.15f, true, pitOn)
        addPipe(listOf(Vec3f(22f, 0.72f, Z1 + 1.55f), Vec3f(22f, 0.72f, ZC), Vec3f(-10.8f, 0.72f, ZC), Vec3f(-10.8f, 0.72f, Z2), Vec3f(-9.8f, 0.72f, Z2)), 0.15f, true, pitOn)
        addPipe(listOf(Vec3f(-0.2f, 1.0f, Z2), Vec3f(1f, 1.0f, Z2), Vec3f(1f, 3.0f, Z2), Vec3f(4.7f, 3.0f, Z2)), 0.15f, true, pitOn)
        addPipe(listOf(Vec3f(9.35f, 3.0f, Z2), Vec3f(10.4f, 3.0f, Z2), Vec3f(10.4f, 2.0f, Z2), Vec3f(11.4f, 2.0f, Z2)), 0.15f, true, pitOn)
        addPipe(listOf(Vec3f(13.65f, 0.9f, Z2), Vec3f(16f, 0.9f, Z2)), 0.15f, true, pitOn)
        addPipe(listOf(Vec3f(18.3f, 0.85f, Z2), Vec3f(outEdgeX + 0.15f, 0.85f, Z2)), 0.15f, true, pitOn)

        val rA = -12.2f + WD; val rB = -10.2f + WD
        addPipe(listOf(Vec3f(7f, 0.9f, Z2), Vec3f(7f, 0.78f, -14.4f + WD), Vec3f(0.4f, 0.78f, -14.4f + WD), Vec3f(0.4f, 0.78f, rA), Vec3f(1f, 0.78f, rA)), 0.15f, true) { isPumpOn("SEC1") }
        addPipe(listOf(Vec3f(7f, 0.9f, Z2), Vec3f(7f, 0.78f, -14.4f + WD), Vec3f(0.4f, 0.78f, -14.4f + WD), Vec3f(0.4f, 0.78f, rB), Vec3f(1f, 0.78f, rB)), 0.15f, true) { isPumpOn("SEC2") }
        addPipe(listOf(Vec3f(1.5f, 1.68f, rA), Vec3f(1.5f, 2.04f, rA), Vec3f(4.9f, 2.04f, rA)), 0.15f, true) { isPumpOn("SEC1") }
        addPipe(listOf(Vec3f(1.5f, 1.68f, rB), Vec3f(1.5f, 2.04f, rB), Vec3f(4.9f, 2.04f, rB)), 0.15f, true) { isPumpOn("SEC2") }
        addPipe(listOf(Vec3f(4.9f, 2.04f, rA), Vec3f(4.9f, 2.04f, rB)), 0.15f, true, secOn)
        addPipe(listOf(Vec3f(4.9f, 2.04f, -11.2f + WD), Vec3f(4.9f, 2.04f, -9f + WD), Vec3f(-5f, 2.04f, -9f + WD), Vec3f(-5f, 1.32f, -13.2f + WD)), 0.15f, true, secOn)

        // 10. LIVING DYNAMIC MESHES (Detailed PPLI Truck, Flapping Birds, Ducks, Fish, Operators, Ghosts)
        val truckB = MeshBuilder()
        truckB.box(4.65f, 0.18f, 0.98f, -0.05f, 0.58f, 0f, 0x1A1C21)
        truckB.box(1.32f, 1.32f, 1.44f, 1.62f, 1.46f, 0f, 0xC3141B)
        truckB.box(0.09f, 0.62f, 1.28f, 2.28f, 1.66f, 0f, 0x1A2E44)
        truckB.box(0.24f, 0.24f, 1.56f, 2.38f, 0.72f, 0f, 0xDDE4EA) // chrome bumper
        truckB.box(0.08f, 0.42f, 0.14f, 2.34f, 1.55f, 0.84f, 0x262B32) // mirror L
        truckB.box(0.08f, 0.42f, 0.14f, 2.34f, 1.55f, -0.84f, 0x262B32) // mirror R
        truckB.box(0.09f, 0.16f, 0.26f, 2.30f, 1.0f, 0.52f, 0xFFF7DC) // headlight L
        truckB.box(0.09f, 0.16f, 0.26f, 2.30f, 1.0f, -0.52f, 0xFFF7DC) // headlight R
        truckB.box(0.08f, 0.14f, 0.24f, -2.35f, 0.78f, 0.52f, 0xDC2626) // taillight L
        truckB.box(0.08f, 0.14f, 0.24f, -2.35f, 0.78f, -0.52f, 0xDC2626) // taillight R
        truckB.cylinder(0.68f, 0.68f, 2.95f, -0.62f, 1.36f, 0f, 24, 0xE2E7EC, axis = 'x')
        truckB.sphere(0.68f, 0.85f, 1.36f, 0f, sx = 0.26f, rings = 8, sectors = 16, rgb = 0xE2E7EC)
        truckB.sphere(0.68f, -2.1f, 1.36f, 0f, sx = 0.26f, rings = 8, sectors = 16, rgb = 0xE2E7EC)
        // Top tank manway domes & side hose carrier
        truckB.cylinder(0.24f, 0.24f, 0.16f, -1.2f, 2.08f, 0f, 12, 0x8F9AA6)
        truckB.cylinder(0.24f, 0.24f, 0.16f, 0.0f, 2.08f, 0f, 12, 0x8F9AA6)
        truckB.cylinder(0.11f, 0.11f, 2.4f, -0.6f, 0.78f, 0.72f, 10, 0x3D4652, axis = 'x')
        val truckBody = truckB.build()

        val decB = MeshBuilder()
        val d0 = decB.addVertex(-1.62f, 1.06f, 0.705f, 0f, 0f, 1f, 0f, 1f)
        val d1 = decB.addVertex(0.42f, 1.06f, 0.705f, 0f, 0f, 1f, 1f, 1f)
        val d2 = decB.addVertex(0.42f, 1.68f, 0.705f, 0f, 0f, 1f, 1f, 0f)
        val d3 = decB.addVertex(-1.62f, 1.68f, 0.705f, 0f, 0f, 1f, 0f, 0f)
        decB.addQuad(d0, d1, d2, d3)
        val e0 = decB.addVertex(0.42f, 1.06f, -0.705f, 0f, 0f, -1f, 0f, 1f)
        val e1 = decB.addVertex(-1.62f, 1.06f, -0.705f, 0f, 0f, -1f, 1f, 1f)
        val e2 = decB.addVertex(-1.62f, 1.68f, -0.705f, 0f, 0f, -1f, 1f, 0f)
        val e3 = decB.addVertex(0.42f, 1.68f, -0.705f, 0f, 0f, -1f, 0f, 0f)
        decB.addQuad(e0, e1, e2, e3)
        val truckDecal = decB.build()

        val truckWheel = MeshBuilder()
            .torus(0.29f, 0.115f, 0f, 0f, 0f, 16, 8, 0x16181C, axis = 'z')
            .cylinder(0.19f, 0.19f, 0.25f, 0f, 0f, 0f, 12, 0xD2D8DE, axis = 'z')
            .build()

        // Split flapping bird wings for lively animation
        val birdBody = MeshBuilder().sphere(0.13f, 0f, 0f, 0f, sx = 2.2f, sy = 0.72f, sz = 0.78f, rings = 6, sectors = 8, rgb = 0xF8F8F2).build()
        val birdWingL = MeshBuilder().segment(Vec3f(0.05f, 0.02f, 0.05f), Vec3f(-0.12f, 0.06f, 0.82f), 0.07f, 6, 0xF8F8F2, caps = true).build()
        val birdWingR = MeshBuilder().segment(Vec3f(0.05f, 0.02f, -0.05f), Vec3f(-0.12f, 0.06f, -0.82f), 0.07f, 6, 0xF8F8F2, caps = true).build()

        val duckB = MeshBuilder()
        duckB.sphere(0.25f, 0f, 0.08f, 0f, sx = 1.38f, sy = 0.76f, sz = 0.92f, rings = 6, sectors = 8, rgb = 0xF5F5EE)
        duckB.sphere(0.145f, 0.29f, 0.34f, 0f, rings = 6, sectors = 8, rgb = 0xF5F5EE)
        duckB.box(0.17f, 0.07f, 0.1f, 0.43f, 0.33f, 0f, 0xF08A1D)
        val duckMesh = duckB.build()

        // 3 sculpted koi/river fish species with streamlined body, forked tail, dorsal & pectoral fins
        val fishKoi = MeshBuilder().koiFish(0xF6F2EC, 0xEA4A1D, 0xFFD9C2).build()
        val fishGold = MeshBuilder().koiFish(0xF68B1E, 0xB82818, 0xFFE29A).build()
        val fishSilver = MeshBuilder().koiFish(0x7DA8C4, 0x3D627E, 0xB8D8EA).build()

        fun buildHuman(vestHex: Int, helmetHex: Int): GlMesh {
            val hb = MeshBuilder()
            hb.cylinder(0.08f, 0.062f, 0.82f, 0f, 0.42f, -0.1f, 8, 0x2F3B52)
            hb.cylinder(0.08f, 0.062f, 0.82f, 0f, 0.42f, 0.1f, 8, 0x2F3B52)
            hb.cylinder(0.185f, 0.155f, 0.66f, 0f, 1.16f, 0f, 12, vestHex)
            hb.cylinder(0.19f, 0.19f, 0.065f, 0f, 1.19f, 0f, 12, 0xE6ECEF)
            hb.cylinder(0.056f, 0.046f, 0.56f, 0f, 1.12f, -0.24f, 8, 0xE8E6DF)
            hb.cylinder(0.056f, 0.046f, 0.56f, 0f, 1.12f, 0.24f, 8, 0xE8E6DF)
            hb.sphere(0.135f, 0f, 1.62f, 0f, rings = 7, sectors = 9, rgb = 0xC68E65)
            hb.sphere(0.155f, 0f, 1.69f, 0f, sy = 0.86f, rings = 7, sectors = 10, rgb = helmetHex)
            return hb.build()
        }

        val workerBody = buildHuman(0xB6E22B, 0xF08A1D)
        val opBodyUtl = buildHuman(0x2F86EE, 0xF4F4EE)
        val opBodyWwt = buildHuman(0xE8731C, 0xF2C200)

        // Sculpted tattered river spirit shroud + sunken hollow eyes/mouth (night easter egg!)
        val ghostMesh = MeshBuilder().ghostShroud(0xDCF2FF).build()
        val ghostFaceMesh = MeshBuilder().ghostFace().build()

        val fishList = (0 until 16).map { i ->
            FishAnim(
                baseZ = -34f + rng.nextFloat() * 44f,
                offX = (rng.nextFloat() - 0.5f) * 3.8f,
                speed = (0.55f + rng.nextFloat() * 0.85f) * (if (i % 2 == 0) 1f else -1f),
                phase = rng.nextFloat() * 6.28f,
                scale = 0.72f + rng.nextFloat() * 0.52f
            )
        }

        val unitSphere = MeshBuilder().sphere(1f, rings = 10, sectors = 14).build()
        val unitRing = MeshBuilder().ring(0.36f, 0.52f, 0f, 0f, 0f, 26).build()
        val unitQuad = MeshBuilder().planeXZ(1f, 1f).build()
        val unitBillboard = MeshBuilder().signQuad(1f, 1f, 0f, 0f, 0f, 0f, 1f).build()
        val flowRingMesh = MeshBuilder().cylinder(0.19f, 0.19f, 0.14f, 0f, 0f, 0f, 12, 0x8CE8FF, caps = false).build()
        val selRingMesh = MeshBuilder().torus(1.55f, 0.085f, 0f, 0.08f, 0f, 32, 8, 0xFFB703).build()

        val labels = listOf(
            LabelAnchor3D("l_sum", "Area Sumur", Vec3f(-4.8f, 3.8f, -3f), 0x0B5FD1, 0xFFFFFF, Area.UTL),
            LabelAnchor3D("l_dis", "Tanki Distribusi", Vec3f(6f, 7.2f, -3f), 0x12896B, 0xFFFFFF, Area.UTL),
            LabelAnchor3D("l_uv", "Filter UV", Vec3f(6f, 4.4f, 9f), 0x4B45A8, 0xFFFFFF, Area.UTL),
            LabelAnchor3D("l_indofood", "PT Indofood", Vec3f(indX, 8.2f, Z1), 0x0B2A5C, 0xFFFFFF, Area.WWT),
            LabelAnchor3D("l_inf", "Bak Influent", Vec3f(-9f, 3.2f, Z1), 0x1D63D6, 0xFFFFFF, Area.WWT),
            LabelAnchor3D("l_rot", "Rotary Screen", Vec3f(3f, 4.0f, Z1), 0x334B6D, 0xFFFFFF, Area.WWT),
            LabelAnchor3D("l_pri", "Primary Tank", Vec3f(7.5f, 5.4f, Z1), 0x12896B, 0xFFFFFF, Area.WWT),
            LabelAnchor3D("l_eq", "Bak Ekualisasi", Vec3f(22f, 3.2f, Z1), 0xB26A00, 0xFFFFFF, Area.WWT),
            LabelAnchor3D("l_aer", "Bak Aerasi", Vec3f(-5f, 3.4f, Z2), 0x6A5BE2, 0xFFFFFF, Area.WWT),
            LabelAnchor3D("l_sec", "Secondary Tank", Vec3f(7f, 5.6f, Z2), 0x12896B, 0xFFFFFF, Area.WWT),
            LabelAnchor3D("l_eff", "Effluent", Vec3f(12.5f, 4.6f, Z2), 0x1D63D6, 0xFFFFFF, Area.WWT),
            LabelAnchor3D("l_river", "Sungai", Vec3f(31.5f, 3.0f, Z2), 0x0B5FD1, 0xFFFFFF, null),
            LabelAnchor3D("l_kantor", "Kantor", Vec3f(-4f, 8.6f, 29f), 0x334B6D, 0xFFFFFF, null)
        )

        return WtpScene(
            skyDome = skyB.build(),
            ground = groundB.build(),
            hills = hillsB.build(),
            concrete = concB.build(),
            asphalt = asphaltB.build(),
            paveMatte = matteB.build(),
            roofMetal = roofB.build(),
            steel = steelB.build(),
            factoryWall = wallB.build(),
            plasterWall = plasterB.build(),
            woodDeck = woodB.build(),
            windows = winB.build(),
            signIndofood = signIndofoodB.build(),
            signKantor = signKantorB.build(),
            signSatpam = signSatpamB.build(),
            signPanel = signPanelB.build(),
            signChemical = signChemB.build(),
            riverMud = mudB.build(),
            riverWater = rWaterB.build(),
            riverFoam = foamB.build(),
            basinWater = bWaterB.build(),
            trunksRocks = trunksB.build(),
            treeTrunks = barkB.build(),
            foliage = leafB.build(),
            pineFoliage = pineLeafB.build(),
            palmFoliage = palmLeafB.build(),
            pipesWater = pipeWB.build(),
            pipesWaste = pipeWasteB.build(),
            lampBulbs = lampB.build(),
            uvPanel = uvPanel,
            rotaryDrum = rotaryDrum,
            clarifierArm1 = clarArm1,
            clarifierArm2 = clarArm2,
            gateBoom = gateBoom,
            gatePivot = gatePivot,
            pumpStatic = pumpStaticB.build(),
            pumpHandles = pumpHandles,
            unitSphere = unitSphere,
            unitRing = unitRing,
            unitQuad = unitQuad,
            unitBillboard = unitBillboard,
            flowRingMesh = flowRingMesh,
            selRingMesh = selRingMesh,
            flows = flows,
            truckBody = truckBody,
            truckDecal = truckDecal,
            truckWheel = truckWheel,
            birdBody = birdBody,
            birdWingL = birdWingL,
            birdWingR = birdWingR,
            duckMesh = duckMesh,
            fishKoi = fishKoi,
            fishGold = fishGold,
            fishSilver = fishSilver,
            workerBody = workerBody,
            opBodyUtl = opBodyUtl,
            opBodyWwt = opBodyWwt,
            ghostMesh = ghostMesh,
            ghostFaceMesh = ghostFaceMesh,
            flagRedMesh = flagRedMesh,
            flagWhiteMesh = flagWhiteMesh,
            lampPositions = lampPositions,
            fishList = fishList,
            labelAnchors = labels,
            outfallPipeX = outPipeTipX,
            outfallPipeY = outPipeY,
            riverOutfallX = outLandX,
            riverOutfallZ = Z2,
            chimneyTop = chimneyTop,
            aerationBubbles = bubbles,
            outfallCore = outCore,
            outfallFoam = outFoam,
            outfallSplash = outSplash
        )
    }
}
