"""
================================================================================
Cat & VHS：貓咪的復古小角落 — 完全寫實電影級質感（Photorealistic / Cinematic）
Blender 5.2 Python 自動建模、程序化 PBR 材質、電影級打光與 GLB 匯出腳本
================================================================================
相容版本：Blender 4.2 / 5.0 / 5.2+
- 所有 Bevel 修改器皆嚴格使用 mod.use_clamp_overlap = True
- 所有 Principled BSDF 與 ShaderNodeMix 插槽皆採跨版本安全存取

使用方式：
1. 開啟 Blender（建議 Cycles 或 EEVEE Next 檢視）
2. 切換至「Scripting」工作區 -> Open 開啟本檔案 -> 按 Alt + P 執行
3. 腳本將自動建立寫實場景並匯出至：<專案資料夾>/public/models/room.glb

保留完整網頁互動命名規範：
- TV_Screen       : 獨立微凸玻璃曲面螢幕（標準正向 [0..1] UV，具玻璃反光 Coat）
- CRT_TV          : 胡桃木／奶茶棕寫實 CRT 電視（含散熱格柵、滾花雙旋鈕、網格喇叭、伸縮天線）
- Tape_25         : 暖橘標籤寫實 VHS 錄影帶（防滑霧黑 ABS 殼、保護蓋接縫、紙質標籤、雙捲輪齒槽）
- Tape_45         : 鼠尾草綠標籤寫實 VHS 錄影帶
- Tape_5          : 霧藍標籤寫實 VHS 錄影帶
- Lamp            : 大理石／黃銅底座、拉絲黃銅彎桿、28 褶微透光棉麻百褶燈罩與金屬拉繩
- Cat             : 解剖學側臥蜷縮橘白虎斑貓（細分頭骨、閉合眼縫、薄壁凹耳與耳毛、交疊前爪、貝茲曲線鬍鬚）
- Wall_Bookshelf  : 左牆雙層胡桃木書架（含工業風黃銅 L 型支架與鎖壁螺絲）
  ├─ Book_Sample_1: 暖橘布面精裝筆記本（含書背凸起與內縮米黃書頁）
  ├─ Book_Sample_2: 鼠尾草綠布面精裝筆記本
  └─ Book_Sample_3: 霧藍布面精裝筆記本

【Three.js 動態排書參考座標（glTF Y-up）】
- Wall_Bookshelf 下層板頂面：x=-2.53, y=1.400, z in [-0.36, +0.54]（面向 +X 室內）
- Wall_Bookshelf 上層板頂面：x=-2.53, y=1.900, z in [-0.84, +0.32]（面向 +X 室內）
================================================================================
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Euler

DEFAULT_PROJECT_DIR = r"c:\Users\user\Desktop\cat-vhs-focus"


def resolve_export_path():
    """取得 public/models/room.glb 完整輸出路徑，若資料夾不存在則自動建立"""
    if "__file__" in globals() and os.path.isfile(globals()["__file__"]):
        base_dir = os.path.dirname(os.path.abspath(globals()["__file__"]))
    elif bpy.data.filepath:
        base_dir = os.path.dirname(os.path.abspath(bpy.data.filepath))
    else:
        base_dir = DEFAULT_PROJECT_DIR

    output_dir = os.path.join(base_dir, "public", "models")
    os.makedirs(output_dir, exist_ok=True)
    return os.path.join(output_dir, "room.glb")


# ------------------------------------------------------------------------------
# 基礎場景與跨版本安全節點工具
# ------------------------------------------------------------------------------
def clear_scene():
    """清空現有物件與孤立資料塊（保留 Scripting 編輯器文字，可重複安心執行）"""
    scene = bpy.context.scene
    if bpy.context.object and bpy.context.object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")

    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)

    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)

    for group in (
        bpy.data.meshes,
        bpy.data.curves,
        bpy.data.materials,
        bpy.data.lights,
        bpy.data.cameras,
        bpy.data.images,
    ):
        for block in list(group):
            if block.users == 0:
                group.remove(block)

    main_col = bpy.data.collections.new("CatVHS_Cinematic")
    scene.collection.children.link(main_col)
    return main_col


def link_to_collection(obj, collection):
    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    collection.objects.link(obj)


def hex_to_linear_rgba(hex_str):
    hex_str = hex_str.lstrip("#")
    r = int(hex_str[0:2], 16) / 255.0
    g = int(hex_str[2:4], 16) / 255.0
    b = int(hex_str[4:6], 16) / 255.0

    def to_lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (to_lin(r), to_lin(g), to_lin(b), 1.0)


def hex_to_srgb_rgb(hex_str):
    hex_str = hex_str.lstrip("#")
    return (
        int(hex_str[0:2], 16) / 255.0,
        int(hex_str[2:4], 16) / 255.0,
        int(hex_str[4:6], 16) / 255.0,
    )


def set_bsdf_input(bsdf, names, value):
    """跨版本安全設定 Principled BSDF 欄位，避免 Blender 4.x / 5.2 型別或名稱差異"""
    for name in names:
        if name in bsdf.inputs:
            sock = bsdf.inputs[name]
            if sock.type == "RGBA" and isinstance(value, (int, float)):
                sock.default_value = (value, value, value, 1.0)
            elif sock.type == "VALUE" and isinstance(value, (tuple, list)):
                sock.default_value = float(value[0])
            else:
                sock.default_value = value
            return


def set_smooth_shading(obj, smooth=True):
    mesh = obj.data
    if hasattr(mesh, "polygons") and len(mesh.polygons) > 0:
        mesh.polygons.foreach_set("use_smooth", [smooth] * len(mesh.polygons))
        mesh.update()


def assign_material(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def add_bevel(obj, width=0.008, segments=3, apply_now=True):
    """所有硬邊皆加真實微倒角，嚴格使用 mod.use_clamp_overlap = True（Blender 5.2 安全）"""
    mod = obj.modifiers.new(name="RealBevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(30)
    mod.use_clamp_overlap = True

    if apply_now:
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        bpy.ops.object.modifier_apply(modifier=mod.name)


def add_subsurf(obj, levels=2, apply_now=True):
    mod = obj.modifiers.new(name="RealSubsurf", type="SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    if apply_now:
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)


def create_box(name, size, location, mat, col, rotation=(0, 0, 0), bevel_width=0.006, bevel_segments=2):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location, rotation=rotation)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    assign_material(obj, mat)
    link_to_collection(obj, col)
    if bevel_width > 0:
        add_bevel(obj, width=bevel_width, segments=bevel_segments, apply_now=True)
    else:
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    set_smooth_shading(obj, True)
    return obj


def create_cylinder(name, radius, depth, location, mat, col, rotation=(0, 0, 0), vertices=24, bevel_width=0.004):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices, radius=radius, depth=depth, location=location, rotation=rotation
    )
    obj = bpy.context.active_object
    obj.name = name
    assign_material(obj, mat)
    link_to_collection(obj, col)
    if bevel_width > 0:
        add_bevel(obj, width=bevel_width, segments=2, apply_now=True)
    set_smooth_shading(obj, True)
    return obj


def create_cone(name, r1, r2, depth, location, mat, col, rotation=(0, 0, 0), vertices=24, bevel_width=0.004):
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices, radius1=r1, radius2=r2, depth=depth, location=location, rotation=rotation
    )
    obj = bpy.context.active_object
    obj.name = name
    assign_material(obj, mat)
    link_to_collection(obj, col)
    if bevel_width > 0:
        add_bevel(obj, width=bevel_width, segments=2, apply_now=True)
    set_smooth_shading(obj, True)
    return obj


def create_sphere(name, radius, location, mat, col, scale=(1, 1, 1), rotation=(0, 0, 0), segs=24, rings=14):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segs, ring_count=rings, radius=radius, location=location, rotation=rotation
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    assign_material(obj, mat)
    link_to_collection(obj, col)
    set_smooth_shading(obj, True)
    return obj


def create_torus(name, major_r, minor_r, location, mat, col, rotation=(0, 0, 0), maj_seg=32, min_seg=14):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=maj_seg,
        minor_segments=min_seg,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.active_object
    obj.name = name
    assign_material(obj, mat)
    link_to_collection(obj, col)
    set_smooth_shading(obj, True)
    return obj


def create_tube(name, points, radii, mat, col, ring_verts=14, cap_ends=True):
    """沿 3D 曲線點位生成平滑寫實管狀幾何體（支援各段漸細半徑）"""
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    obj = bpy.data.objects.new(name, mesh)
    link_to_collection(obj, col)

    bm = bmesh.new()
    rings = []
    up_ref = Vector((0, 0, 1))

    for i, pt in enumerate(points):
        p = Vector(pt)
        if i == 0:
            tangent = (Vector(points[1]) - p).normalized()
        elif i == len(points) - 1:
            tangent = (p - Vector(points[i - 1])).normalized()
        else:
            tangent = (Vector(points[i + 1]) - Vector(points[i - 1])).normalized()

        ref = up_ref if abs(tangent.dot(up_ref)) < 0.92 else Vector((1, 0, 0))
        binorm = tangent.cross(ref).normalized()
        norm = binorm.cross(tangent).normalized()

        r = radii[i] if isinstance(radii, (list, tuple)) else radii
        ring = []
        for k in range(ring_verts):
            ang = (2.0 * math.pi * k) / ring_verts
            ring.append(bm.verts.new(p + (norm * math.cos(ang) + binorm * math.sin(ang)) * r))
        rings.append(ring)

    for i in range(len(rings) - 1):
        r1, r2 = rings[i], rings[i + 1]
        for k in range(ring_verts):
            kn = (k + 1) % ring_verts
            bm.faces.new((r1[k], r1[kn], r2[kn], r2[k]))

    if cap_ends:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

    bm.to_mesh(mesh)
    bm.free()

    assign_material(obj, mat)
    set_smooth_shading(obj, True)
    return obj


def join_objects(objects, final_name, origin_world_pos=None, parent=None):
    """合併多個零件成單一命名物件，保留全部材質槽，並支援精準原點與父層級掛載"""
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    joined = bpy.context.active_object
    joined.name = final_name
    joined.data.name = f"{final_name}_Mesh"

    if origin_world_pos is not None:
        bpy.context.scene.cursor.location = Vector(origin_world_pos)
        bpy.ops.object.origin_set(type="ORIGIN_CURSOR")

    if parent is not None:
        parent_keep_transform(joined, parent)

    return joined


def parent_keep_transform(child, parent):
    world_mat = child.matrix_world.copy()
    child.parent = parent
    child.matrix_parent_inverse = parent.matrix_world.inverted()
    child.matrix_world = world_mat


# ------------------------------------------------------------------------------
# 電影級純淨 PBR 材質庫（純 Principled BSDF 單色＋極細微 Noise Texture 凹凸，無 Wave 條紋）
# ------------------------------------------------------------------------------
def create_simple_pbr(
    name,
    hex_color,
    roughness=0.5,
    metallic=0.0,
    coat=0.0,
    coat_roughness=0.1,
    sheen=0.0,
    subsurface=0.0,
    emission_hex=None,
    emission_strength=0.0,
    bump_scale=0.0,
    bump_strength=0.0,
    bump_distance=0.002,
):
    if name in bpy.data.materials:
        return bpy.data.materials[name]

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")

    set_bsdf_input(bsdf, ["Base Color"], hex_to_linear_rgba(hex_color))
    set_bsdf_input(bsdf, ["Roughness"], roughness)
    set_bsdf_input(bsdf, ["Metallic"], metallic)
    if coat > 0:
        set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], coat)
        set_bsdf_input(bsdf, ["Coat Roughness", "Clearcoat Roughness"], coat_roughness)
    if sheen > 0:
        set_bsdf_input(bsdf, ["Sheen Weight", "Sheen"], sheen)
        set_bsdf_input(bsdf, ["Sheen Roughness"], 0.45)
    if subsurface > 0:
        set_bsdf_input(bsdf, ["Subsurface Weight", "Subsurface"], subsurface)
        set_bsdf_input(bsdf, ["Subsurface Scale"], 0.015)
    if emission_hex and emission_strength > 0:
        set_bsdf_input(bsdf, ["Emission Color", "Emission"], hex_to_linear_rgba(emission_hex))
        set_bsdf_input(bsdf, ["Emission Strength"], emission_strength)

    if bump_scale > 0 and bump_strength > 0:
        tc = nodes.new("ShaderNodeTexCoord")
        tc.location = (-680, -240)
        noise = nodes.new("ShaderNodeTexNoise")
        noise.location = (-440, -240)
        noise.inputs["Scale"].default_value = bump_scale
        noise.inputs["Detail"].default_value = 8.0
        noise.inputs["Roughness"].default_value = 0.65

        bump = nodes.new("ShaderNodeBump")
        bump.location = (-200, -240)
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = bump_distance

        links.new(tc.outputs["Object"], noise.inputs["Vector"])
        links.new(noise.outputs["Fac"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def create_walnut_wood_material(
    name, base_hex="#634832", roughness=0.48, bump_scale=95.0, bump_strength=0.04
):
    """純淨溫潤暖胡桃木實木材質（純 Principled BSDF 暖胡桃木單色＋極細微 Noise 凹凸，無條紋）"""
    return create_simple_pbr(
        name=name,
        hex_color=base_hex,
        roughness=roughness,
        coat=0.10,
        coat_roughness=0.35,
        bump_scale=bump_scale,
        bump_strength=bump_strength,
        bump_distance=0.001,
    )


def create_tabby_fur_material(name):
    """
    柔和橘白貓毛皮材質（僅使用細緻 Noise Texture＋微細毛流 Bump＋絲絨 Sheen，無粗條紋）
    """
    if name in bpy.data.materials:
        return bpy.data.materials[name]

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")

    set_bsdf_input(bsdf, ["Base Color"], hex_to_linear_rgba("#CC7A3F"))
    set_bsdf_input(bsdf, ["Roughness"], 0.84)
    set_bsdf_input(bsdf, ["Sheen Weight", "Sheen"], 0.72)
    set_bsdf_input(bsdf, ["Sheen Roughness"], 0.42)
    set_bsdf_input(bsdf, ["Sheen Tint"], hex_to_linear_rgba("#FFE5C4"))
    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.22)

    tc = nodes.new("ShaderNodeTexCoord")
    tc.location = (-860, 0)

    # 柔和自然薑橘毛色漸變（低對比 Noise，無斑馬紋）
    noise_color = nodes.new("ShaderNodeTexNoise")
    noise_color.location = (-580, 160)
    noise_color.inputs["Scale"].default_value = 9.5
    noise_color.inputs["Detail"].default_value = 6.0

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.location = (-300, 160)
    ramp.color_ramp.elements[0].position = 0.28
    ramp.color_ramp.elements[0].color = hex_to_linear_rgba("#B2622E")
    ramp.color_ramp.elements[1].position = 0.74
    ramp.color_ramp.elements[1].color = hex_to_linear_rgba("#DC9356")

    # 微細毛流 Bump
    noise_fur = nodes.new("ShaderNodeTexNoise")
    noise_fur.location = (-580, -140)
    noise_fur.inputs["Scale"].default_value = 180.0
    noise_fur.inputs["Detail"].default_value = 10.0
    noise_fur.inputs["Roughness"].default_value = 0.70

    bump = nodes.new("ShaderNodeBump")
    bump.location = (-260, -140)
    bump.inputs["Strength"].default_value = 0.08
    bump.inputs["Distance"].default_value = 0.0015

    links.new(tc.outputs["Object"], noise_color.inputs["Vector"])
    links.new(noise_color.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    links.new(tc.outputs["Object"], noise_fur.inputs["Vector"])
    links.new(noise_fur.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def create_woven_fabric_material(
    name, hex_color, roughness=0.94, subsurface=0.25, noise_scale=180.0, bump_strength=0.05
):
    """純淨奶油米白棉麻／亞麻／地毯布料材質（純 Principled BSDF 單色＋極細微 Noise 凹凸，無 Wave 格紋）"""
    return create_simple_pbr(
        name=name,
        hex_color=hex_color,
        roughness=roughness,
        sheen=0.38,
        subsurface=subsurface,
        bump_scale=noise_scale,
        bump_strength=bump_strength,
        bump_distance=0.0008,
    )


def create_marble_material(name):
    """溫潤奶油大理石檯燈底座材質（純 Principled BSDF 單色＋極細微 Noise 質感）"""
    return create_simple_pbr(
        name=name,
        hex_color="#EAE3D7",
        roughness=0.28,
        coat=0.35,
        coat_roughness=0.14,
        bump_scale=120.0,
        bump_strength=0.02,
        bump_distance=0.0008,
    )


def create_vhs_paper_label_material(name, accent_hex, paper_hex="#F5EDDF"):
    """高 Roughness 霧面復古紙質標籤貼圖（打包內嵌進 GLB）"""
    if name in bpy.data.materials:
        return bpy.data.materials[name]

    w, h = 160, 40
    img = bpy.data.images.new(name=f"{name}_Tex", width=w, height=h, alpha=False)
    pr, pg, pb = hex_to_srgb_rgb(paper_hex)
    ar, ag, ab = hex_to_srgb_rgb(accent_hex)
    ir, ig, ib = hex_to_srgb_rgb("#3A3029")

    pixels = [0.0] * (w * h * 4)
    for y in range(h):
        for x in range(w):
            idx = (y * w + x) * 4
            # 極微弱紙纖維噪點感
            grain = (((x * 37 + y * 91) % 11) - 5) * 0.004
            r, g, b = pr + grain, pg + grain, pb + grain

            if 0 <= x <= 20:
                r, g, b = ar, ag, ab
            elif y in (7, 8, 9) and 28 <= x <= w - 12:
                r, g, b = ar, ag, ab
            elif y in (18, 19) and 28 <= x <= w - 42:
                r, g, b = ir, ig, ib
            elif y in (26, 27) and 28 <= x <= w - 58:
                r, g, b = ir, ig, ib
            elif w - 30 <= x <= w - 10 and 14 <= y <= 28:
                r, g, b = ar, ag, ab

            pixels[idx] = max(0.0, min(1.0, r))
            pixels[idx + 1] = max(0.0, min(1.0, g))
            pixels[idx + 2] = max(0.0, min(1.0, b))
            pixels[idx + 3] = 1.0

    img.pixels.foreach_set(pixels)
    img.pack()

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")

    tex = nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.location = (-340, 180)
    links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    set_bsdf_input(bsdf, ["Roughness"], 0.90)  # 高 Roughness 霧面紙感
    set_bsdf_input(bsdf, ["Specular IOR Level", "Specular"], 0.18)
    return mat


def build_materials():
    return {
        # 空間與建築硬體
        "cream_wall": create_simple_pbr(
            "Mat_LatexWall_Cream", "#F2E9DB", roughness=0.86, bump_scale=160.0, bump_strength=0.045, bump_distance=0.0015
        ),
        "baseboard": create_simple_pbr("Mat_Baseboard_WoodCream", "#E9DFCF", roughness=0.58, bump_scale=40.0, bump_strength=0.02),
        "floor_walnut": create_walnut_wood_material(
            "Mat_Floor_LightWalnut", base_hex="#9B7A5A", roughness=0.45, bump_scale=110.0, bump_strength=0.035
        ),
        "rug_jute": create_woven_fabric_material(
            "Mat_Rug_BraidedCream", "#F1E7D5", roughness=0.95, subsurface=0.06, noise_scale=220.0, bump_strength=0.07
        ),
        "rug_jute_alt": create_woven_fabric_material(
            "Mat_Rug_BraidedTone", "#E8DCC7", roughness=0.95, subsurface=0.06, noise_scale=240.0, bump_strength=0.08
        ),
        "window_wood": create_simple_pbr("Mat_Window_PaintedWood", "#F4EFE6", roughness=0.46, coat=0.15, coat_roughness=0.25),
        "curtain_linen": create_woven_fabric_material(
            "Mat_Curtain_RawLinen", "#F6F0E4", roughness=0.95, subsurface=0.25, noise_scale=200.0, bump_strength=0.045
        ),
        "sky_backdrop": create_simple_pbr(
            "Mat_SkyBackdrop", "#BBD8EE", roughness=0.85, emission_hex="#D9ECFA", emission_strength=0.52
        ),
        # 溫潤暖胡桃木實木家具與金屬件
        "walnut_cabinet": create_walnut_wood_material(
            "Mat_Walnut_Cabinet", base_hex="#634832", roughness=0.48, bump_scale=105.0, bump_strength=0.04
        ),
        "walnut_shelf": create_walnut_wood_material(
            "Mat_Walnut_Shelf", base_hex="#674B35", roughness=0.48, bump_scale=105.0, bump_strength=0.04
        ),
        "brass_brushed": create_simple_pbr(
            "Mat_BrushedBrass", "#CFA85B", roughness=0.28, metallic=0.90, bump_scale=220.0, bump_strength=0.025
        ),
        "bronze_antique": create_simple_pbr("Mat_AntiqueBronze", "#8B663C", roughness=0.34, metallic=0.86),
        "chrome_metal": create_simple_pbr("Mat_Chrome", "#DCDAD4", roughness=0.18, metallic=0.95),
        "knob_metal": create_simple_pbr("Mat_KnurledDialMetal", "#C6C0B6", roughness=0.30, metallic=0.85),
        "black_iron": create_simple_pbr("Mat_MatteBlackIron", "#242220", roughness=0.48, metallic=0.78),
        # 復古 CRT 電視機（獨立深灰古銅金屬外殼：Metallic 0.70, Roughness 0.35）
        "tv_shell": create_simple_pbr(
            "Mat_TV_VintageDarkMetal",
            "#3A3532",
            roughness=0.35,
            metallic=0.70,
            coat=0.12,
            coat_roughness=0.28,
            bump_scale=280.0,
            bump_strength=0.015,
            bump_distance=0.0008,
        ),
        "tv_rear": create_simple_pbr("Mat_TV_RearPlastic", "#3C3530", roughness=0.62, bump_scale=180.0, bump_strength=0.03),
        "tv_bezel": create_simple_pbr("Mat_TV_DarkBezel", "#2C2927", roughness=0.58, bump_scale=200.0, bump_strength=0.02),
        "tv_led": create_simple_pbr("Mat_TV_LED", "#FF9552", roughness=0.35, emission_hex="#FF7E38", emission_strength=2.2),
        "tv_screen": create_simple_pbr(
            "Mat_TV_ScreenGlass",
            "#181E20",
            roughness=0.12,
            coat=0.55,
            coat_roughness=0.06,
            emission_hex="#263134",
            emission_strength=0.22,
        ),
        # 寫實 VHS 錄影帶（霧面黑 ABS + 紙質標籤貼紙 + 白色齒槽捲輪）
        "vhs_abs": create_simple_pbr(
            "Mat_VHS_BlackABS", "#1E1D1C", roughness=0.64, bump_scale=240.0, bump_strength=0.035
        ),
        "vhs_reel": create_simple_pbr("Mat_VHS_WhiteReel", "#EAE3D7", roughness=0.55),
        "vhs_tape_ribbon": create_simple_pbr("Mat_VHS_MagTape", "#14110F", roughness=0.28, metallic=0.15),
        "tape_25_label": create_vhs_paper_label_material("Mat_Tape25_PaperLabel", "#DE7A4F"),
        "tape_45_label": create_vhs_paper_label_material("Mat_Tape45_PaperLabel", "#6E997B"),
        "tape_5_label": create_vhs_paper_label_material("Mat_Tape5_PaperLabel", "#6C90AB"),
        # 檯燈（大理石底座 + 微透光粗織棉麻百褶燈罩）
        "lamp_marble": create_marble_material("Mat_Lamp_MarbleBase"),
        "lamp_shade": create_woven_fabric_material(
            "Mat_Lamp_CottonLinenShade", "#F5ECE0", roughness=0.90, subsurface=0.40, noise_scale=220.0, bump_strength=0.045
        ),
        "lamp_bulb": create_simple_pbr(
            "Mat_Lamp_2700KBulb", "#FFE8BA", roughness=0.35, emission_hex="#FFB95E", emission_strength=3.6
        ),
        # 寫實熟睡橘白虎斑貓
        "cat_tabby": create_tabby_fur_material("Mat_Cat_GingerTabbyFur"),
        "cat_cream": create_simple_pbr(
            "Mat_Cat_CreamFur",
            "#F1E6D6",
            roughness=0.85,
            sheen=0.68,
            bump_scale=140.0,
            bump_strength=0.12,
            bump_distance=0.002,
        ),
        "cat_nose": create_simple_pbr("Mat_Cat_WetPinkNose", "#D88986", roughness=0.25, coat=0.45, coat_roughness=0.15),
        "cat_inner_ear": create_simple_pbr("Mat_Cat_InnerEarSkin", "#E2B2AA", roughness=0.72, subsurface=0.25),
        "cat_eyelid": create_simple_pbr("Mat_Cat_ClosedEyelid", "#2C1D15", roughness=0.62),
        "cat_whisker": create_simple_pbr("Mat_Cat_WhiskerWhite", "#F8F4EC", roughness=0.42),
        # 素燒紅陶盆、泥土與植物（含透光 Subsurface）
        "terracotta": create_simple_pbr(
            "Mat_TerracottaClay", "#B96B49", roughness=0.85, bump_scale=130.0, bump_strength=0.14, bump_distance=0.0025
        ),
        "soil": create_simple_pbr(
            "Mat_OrganicSoil", "#3A281C", roughness=0.95, bump_scale=95.0, bump_strength=0.38, bump_distance=0.005
        ),
        "leaf_deep": create_simple_pbr(
            "Mat_Leaf_FiddleDeep", "#2E5434", roughness=0.46, coat=0.18, subsurface=0.30, bump_scale=50.0, bump_strength=0.05
        ),
        "leaf_mid": create_simple_pbr(
            "Mat_Leaf_MonsteraMid", "#3E6B42", roughness=0.48, coat=0.15, subsurface=0.30, bump_scale=50.0, bump_strength=0.05
        ),
        "leaf_fresh": create_simple_pbr(
            "Mat_Leaf_FreshGreen", "#588555", roughness=0.50, coat=0.12, subsurface=0.32, bump_scale=50.0, bump_strength=0.04
        ),
        "succulent": create_simple_pbr("Mat_Succulent_Fleshy", "#6C9472", roughness=0.58, subsurface=0.28),
        # 布面精裝書與馬克杯
        "book_orange": create_woven_fabric_material("Mat_BookCloth_Orange", "#C9724B", roughness=0.88, subsurface=0.0, noise_scale=220.0, bump_strength=0.05),
        "book_sage": create_woven_fabric_material("Mat_BookCloth_Sage", "#6B8E74", roughness=0.88, subsurface=0.0, noise_scale=220.0, bump_strength=0.05),
        "book_blue": create_woven_fabric_material("Mat_BookCloth_MistBlue", "#67859C", roughness=0.88, subsurface=0.0, noise_scale=220.0, bump_strength=0.05),
        "book_pages": create_simple_pbr("Mat_Book_CreamPages", "#EFE5D1", roughness=0.86, bump_scale=190.0, bump_strength=0.05),
        "mug_ceramic": create_simple_pbr("Mat_Mug_Stoneware", "#ECE2D2", roughness=0.32, coat=0.35, coat_roughness=0.14),
        "coffee": create_simple_pbr("Mat_Coffee_Dark", "#3B2214", roughness=0.15, coat=0.45),
        # 掛畫
        "art_canvas": create_woven_fabric_material("Mat_Art_Canvas", "#F4EBDC", roughness=0.88, subsurface=0.0, noise_scale=200.0, bump_strength=0.04),
        "art_ochre": create_simple_pbr("Mat_Art_Ochre", "#C67B52", roughness=0.80),
        "art_umber": create_simple_pbr("Mat_Art_Umber", "#8E6F56", roughness=0.82),
        "art_moss": create_simple_pbr("Mat_Art_Moss", "#5E7B60", roughness=0.82),
    }


# ------------------------------------------------------------------------------
# 1. 寫實側臥蜷縮熟睡橘白虎斑貓（Cat）：解剖學雕塑＋細分曲面＋貝茲曲線鬍鬚
# ------------------------------------------------------------------------------
def build_anatomical_cat_torso(name, origin, mat, col):
    """
    以真實貓科脊椎、肩胛骨、肋骨與微壓平接觸底面雕塑側臥蜷縮軀幹
    """
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    obj = bpy.data.objects.new(name, mesh)
    link_to_collection(obj, col)

    bm = bmesh.new()
    # 沿自然蜷縮脊椎曲線的 11 個解剖截面：(x, y, z_center, width_r, height_r, spine_arch_bias)
    stations = [
        (-0.20, -0.02, 0.048, 0.048, 0.044, 0.00),  # 尾根骨盆後端
        (-0.17,  0.03, 0.070, 0.088, 0.068, 0.08),  # 圓潤大腿臀部
        (-0.12,  0.06, 0.082, 0.112, 0.080, 0.14),  # 後腰
        (-0.06,  0.07, 0.088, 0.122, 0.086, 0.16),  # 飽滿肋骨中段（微弓背脊）
        ( 0.01,  0.06, 0.086, 0.118, 0.084, 0.14),  # 前胸肋骨
        ( 0.07,  0.03, 0.082, 0.104, 0.080, 0.18),  # 微微隆起的肩胛骨處
        ( 0.12, -0.01, 0.072, 0.082, 0.070, 0.08),  # 頸肩過渡
        ( 0.15, -0.05, 0.066, 0.064, 0.062, 0.02),  # 頸部
    ]

    ring_verts = 16
    rings = []
    ox, oy, oz = origin

    for i, (sx, sy, sz, rw, rh, arch) in enumerate(stations):
        p = Vector((ox + sx, oy + sy, oz + sz))
        if i == 0:
            tang = Vector((stations[1][0] - sx, stations[1][1] - sy, 0)).normalized()
        elif i == len(stations) - 1:
            tang = Vector((sx - stations[i - 1][0], sy - stations[i - 1][1], 0)).normalized()
        else:
            tang = Vector((stations[i + 1][0] - stations[i - 1][0], stations[i + 1][1] - stations[i - 1][1], 0)).normalized()

        side_dir = Vector((-tang.y, tang.x, 0)).normalized()
        up_dir = Vector((0, 0, 1))

        ring = []
        for k in range(ring_verts):
            ang = (2.0 * math.pi * k) / ring_verts
            cs, sn = math.cos(ang), math.sin(ang)
            # 背脊微隆弧度
            spine_lift = arch * 0.045 * max(0.0, sn) ** 2
            local_z = sn * rh + spine_lift
            world_p = p + side_dir * (cs * rw) + up_dir * local_z
            # 身體真實重力壓貼電視機頂面（絕不穿模，底部自然壓平服貼）
            if world_p.z < oz + 0.004:
                world_p.z = oz + 0.004
            ring.append(bm.verts.new(world_p))
        rings.append(ring)

    for i in range(len(rings) - 1):
        r1, r2 = rings[i], rings[i + 1]
        for k in range(ring_verts):
            kn = (k + 1) % ring_verts
            bm.faces.new((r1[k], r1[kn], r2[kn], r2[k]))

    # 圓潤前後端封蓋
    back_center = bm.verts.new((ox - 0.225, oy - 0.035, oz + 0.042))
    for k in range(ring_verts):
        kn = (k + 1) % ring_verts
        bm.faces.new((back_center, rings[0][kn], rings[0][k]))

    front_center = bm.verts.new((ox + 0.17, oy - 0.075, oz + 0.062))
    for k in range(ring_verts):
        kn = (k + 1) % ring_verts
        bm.faces.new((front_center, rings[-1][k], rings[-1][kn]))

    bm.to_mesh(mesh)
    bm.free()

    assign_material(obj, mat)
    add_subsurf(obj, levels=2, apply_now=True)
    set_smooth_shading(obj, True)
    return obj


def build_anatomical_cat_head(name, head_center, head_rot, mat, col):
    """
    以解剖比例雕塑真實貓科頭骨（寬額骨、顴骨、眼窩凹陷、微凸口鼻橋、飽滿鬍鬚墊、下巴）
    """
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    obj = bpy.data.objects.new(name, mesh)
    link_to_collection(obj, col)

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=0.076)

    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # 基礎貓科頭骨長寬比（稍寬額骨與顴骨）
        x *= 1.12
        y *= 1.06
        z *= 0.94

        # 臉朝 -Y 方向：建立微凸口鼻部（y < -0.04）
        if y < -0.035:
            muzzle_w = math.exp(-((x / 0.044) ** 2)) * math.exp(-(((z + 0.014) / 0.034) ** 2))
            y -= muzzle_w * 0.038

        # 雙側飽滿鬍鬚墊（Whisker Pads）
        for side in (-1, 1):
            pad = math.exp(-(((x - side * 0.022) / 0.022) ** 2)) * math.exp(-(((z + 0.022) / 0.020) ** 2))
            if y < -0.04:
                y -= pad * 0.014

        # 真實眼窩微凹陷（Orbital Sockets，讓閉合眼縫自然服貼）
        for side in (-1, 1):
            socket = math.exp(-(((x - side * 0.034) / 0.019) ** 2)) * math.exp(-(((z - 0.010) / 0.014) ** 2))
            if y < -0.025:
                y += socket * 0.011

        # 顴骨臉頰豐滿度
        cheek = math.exp(-(((abs(x) - 0.056) / 0.024) ** 2)) * math.exp(-(((z + 0.008) / 0.026) ** 2))
        x += math.copysign(cheek * 0.012, x)

        # 下巴微收弧度
        if z < -0.045 and y < -0.02:
            z += 0.006

        v.co = Vector((x, y, z))

    bm.to_mesh(mesh)
    bm.free()

    obj.location = head_center
    obj.rotation_euler = head_rot
    assign_material(obj, mat)
    add_subsurf(obj, levels=2, apply_now=True)
    set_smooth_shading(obj, True)
    return obj


def build_concave_cat_ear(name, location, rotation, side, outer_mat, inner_mat, tuft_mat, col):
    """建立薄壁內凹真實三角形貓耳（外毛皮 + 內側淺粉凹陷耳殼 + 白色細耳毛簇）"""
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    obj = bpy.data.objects.new(name, mesh)
    link_to_collection(obj, col)

    bm = bmesh.new()
    # 7 層由耳根到耳尖的薄弧片（具真實內凹弧度）
    rows = []
    segs_h = 6
    segs_w = 5
    ear_h = 0.068
    ear_w = 0.056

    for ih in range(segs_h + 1):
        t = ih / segs_h
        w_here = ear_w * ((1.0 - t) ** 0.78) + 0.004
        z = t * ear_h
        # 耳殼內凹深度（往 +Y 凹進去的耳窩弧度）
        cup_depth = 0.016 * math.sin(t * math.pi) * (1.0 - 0.25 * t)
        row = []
        for iw in range(segs_w + 1):
            u = (iw / segs_w) * 2.0 - 1.0  # -1..+1
            x = u * (w_here * 0.5)
            # 中央往 +Y 凹陷，兩側耳廓邊緣往 -Y 微卷包覆
            y = cup_depth * (1.0 - u * u) - 0.004 * (u * u)
            row.append(bm.verts.new((x, y, z)))
        rows.append(row)

    for ih in range(segs_h):
        for iw in range(segs_w):
            bm.faces.new((rows[ih][iw], rows[ih][iw + 1], rows[ih + 1][iw + 1], rows[ih + 1][iw]))

    bm.to_mesh(mesh)
    bm.free()

    obj.data.materials.append(outer_mat)
    obj.data.materials.append(inner_mat)

    solid = obj.modifiers.new(name="EarThinWall", type="SOLIDIFY")
    solid.thickness = 0.0055
    solid.offset = 1.0
    solid.material_offset = 1  # 內凹面自動套用淺粉色耳內材質
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=solid.name)

    add_subsurf(obj, levels=1, apply_now=True)
    obj.location = location
    obj.rotation_euler = rotation
    set_smooth_shading(obj, True)

    # 白色細耳毛簇（從耳內基部柔和探出 3 根微彎毛束）
    ear_parts = [obj]
    rot_m = Euler(rotation, "XYZ").to_matrix()
    loc_v = Vector(location)
    for k in range(3):
        local_pts = [
            Vector(((-0.008 + k * 0.007) * side, 0.006, 0.012 + k * 0.006)),
            Vector(((-0.016 + k * 0.005) * side, -0.006, 0.022 + k * 0.007)),
            Vector(((-0.022 + k * 0.004) * side, -0.015, 0.027 + k * 0.008)),
        ]
        world_pts = [loc_v + rot_m @ p for p in local_pts]
        ear_parts.append(create_tube(f"{name}_Tuft_{k}", world_pts, [0.0022, 0.0014, 0.0005], tuft_mat, col, ring_verts=6))

    return ear_parts


def build_cat_paw_with_toes(name, location, yaw, mat, col):
    """建立含真實趾縫起伏與掌心微壓平的貓爪"""
    px, py, pz = location
    rot_m = Euler((0, 0, yaw), "XYZ").to_matrix()
    base_v = Vector((px, py, pz))
    parts = []

    # 掌背主體（底部服貼電視頂面）
    palm = create_sphere(f"{name}_Palm", 0.028, (0, 0, 0.016), mat, col, scale=(1.15, 1.35, 0.56), segs=16, rings=10)
    palm.location = base_v + rot_m @ Vector((0, 0, 0.016))
    palm.rotation_euler = (0, 0, yaw)
    parts.append(palm)

    # 4 根清晰獨立的圓潤腳趾（自然形成趾縫起伏）
    toe_offsets = [(-0.021, -0.028, 0.012), (-0.007, -0.036, 0.013), (0.007, -0.036, 0.013), (0.021, -0.028, 0.012)]
    for i, (tx, ty, tz) in enumerate(toe_offsets):
        toe = create_sphere(f"{name}_Toe_{i}", 0.0115, (0, 0, 0), mat, col, scale=(0.82, 1.25, 0.72), segs=12, rings=8)
        toe.location = base_v + rot_m @ Vector((tx, ty, tz))
        toe.rotation_euler = (0, 0, yaw)
        parts.append(toe)

    return parts


def create_bezier_whiskers(head_center, head_rot, mat, col):
    """使用真實 Bézier Curves 建立臉頰兩側 5 對自然微垂白色細長鬍鬚，轉網格供 GLB 保留"""
    rot_m = Euler(head_rot, "XYZ").to_matrix()
    hc = Vector(head_center)
    whisker_meshes = []

    for side in (-1, 1):
        for i in range(5):
            curve_data = bpy.data.curves.new(name=f"Whisker_{side}_{i}", type="CURVE")
            curve_data.dimensions = "3D"
            curve_data.resolution_u = 8
            curve_data.bevel_depth = 0.00085
            curve_data.bevel_resolution = 2

            spline = curve_data.splines.new("BEZIER")
            spline.bezier_points.add(2)  # 共 3 個貝茲控制點

            # 由鬍鬚墊位置向外、略向後、自然微垂弧度
            y_off = -0.092 + (i % 2) * 0.005
            z_off = -0.013 - i * 0.0045
            spread = 0.078 + (2 - abs(i - 2)) * 0.018

            p0 = hc + rot_m @ Vector((side * 0.024, y_off, z_off))
            p1 = hc + rot_m @ Vector((side * (0.024 + spread * 0.55), y_off + 0.008, z_off - 0.004 + (2 - i) * 0.004))
            p2 = hc + rot_m @ Vector((side * (0.024 + spread), y_off + 0.022, z_off - 0.022))

            pts = [p0, p1, p2]
            radii = [1.0, 0.68, 0.18]
            for bp, pt, rad in zip(spline.bezier_points, pts, radii):
                bp.co = pt
                bp.radius = rad
                bp.handle_left_type = "AUTO"
                bp.handle_right_type = "AUTO"

            curve_obj = bpy.data.objects.new(f"Cat_Whisker_{side}_{i}", curve_data)
            link_to_collection(curve_obj, col)
            assign_material(curve_obj, mat)

            # 轉為網格以便併入 Cat 並完整匯出至 .glb
            bpy.ops.object.select_all(action="DESELECT")
            curve_obj.select_set(True)
            bpy.context.view_layer.objects.active = curve_obj
            bpy.ops.object.convert(target="MESH")
            whisker_meshes.append(bpy.context.active_object)

    return whisker_meshes


def build_realistic_cat(col, mats, tv_top_z):
    cx, cy, cz = -0.18, 1.28, tv_top_z
    parts = []

    # 1. 解剖學側臥蜷縮軀幹（底部壓貼機頂 Z = cz）
    parts.append(build_anatomical_cat_torso("Cat_Torso", (cx, cy, cz), mats["cat_tabby"], col))

    # 奶油白胸前與下腹柔毛（貼合胸口與前爪之間）
    parts.append(
        create_sphere(
            "Cat_CreamChest",
            radius=0.068,
            location=(cx + 0.115, cy - 0.068, cz + 0.048),
            scale=(1.05, 0.82, 0.68),
            mat=mats["cat_cream"],
            col=col,
            segs=20,
            rings=12,
        )
    )

    # 2. 交疊於胸前的真實前臂與帶趾縫前爪（服貼機頂）
    arm_l_pts = [(cx + 0.09, cy - 0.03, cz + 0.062), (cx + 0.125, cy - 0.10, cz + 0.030), (cx + 0.105, cy - 0.145, cz + 0.018)]
    arm_r_pts = [(cx + 0.05, cy - 0.04, cz + 0.058), (cx + 0.045, cy - 0.11, cz + 0.026), (cx + 0.075, cy - 0.148, cz + 0.018)]
    parts.append(create_tube("Cat_Forearm_L", arm_l_pts, [0.036, 0.028, 0.022], mats["cat_tabby"], col, ring_verts=14))
    parts.append(create_tube("Cat_Forearm_R", arm_r_pts, [0.034, 0.026, 0.022], mats["cat_tabby"], col, ring_verts=14))
    parts.extend(build_cat_paw_with_toes("Cat_Paw_L", (cx + 0.108, cy - 0.155, cz), math.radians(-18), mats["cat_cream"], col))
    parts.extend(build_cat_paw_with_toes("Cat_Paw_R", (cx + 0.052, cy - 0.148, cz), math.radians(24), mats["cat_cream"], col))

    # 3. 真實貓科頭骨（微微側枕在前爪上方安穩熟睡）
    head_center = (cx + 0.155, cy - 0.105, cz + 0.088)
    head_rot = (math.radians(14), math.radians(16), math.radians(-22))
    parts.append(build_anatomical_cat_head("Cat_Head", head_center, head_rot, mats["cat_tabby"], col))

    rot_m = Euler(head_rot, "XYZ").to_matrix()
    hc = Vector(head_center)

    # 奶油白下巴與鬍鬚墊柔白毛區
    for side in (-1, 1):
        pad_pos = hc + rot_m @ Vector((side * 0.020, -0.094, -0.022))
        parts.append(create_sphere(f"Cat_CreamPad_{side}", 0.020, pad_pos, mats["cat_cream"], col, scale=(1.15, 0.72, 0.82), segs=14, rings=10))
    chin_pos = hc + rot_m @ Vector((0.0, -0.088, -0.044))
    parts.append(create_sphere("Cat_CreamChin", 0.022, chin_pos, mats["cat_cream"], col, scale=(1.2, 0.85, 0.65), segs=14, rings=10))

    # 微濕潤粉紅三角鼻頭（Roughness 0.25）
    nose_pos = hc + rot_m @ Vector((0.0, -0.108, -0.011))
    nose = create_cone("Cat_WetNose", 0.011, 0.004, 0.012, nose_pos, mats["cat_nose"], col, vertices=3, bevel_width=0.003)
    nose.rotation_euler = (rot_m @ Euler((math.radians(90), 0, math.radians(180)), "XYZ").to_matrix()).to_euler()
    parts.append(nose)

    # 雙眼完全閉合：貼合眼窩弧度的細長深褐色睡覺眼縫（無圓球眼睛！）
    for side in (-1, 1):
        lid_local = [
            Vector((side * 0.018, -0.084, 0.010)),
            Vector((side * 0.032, -0.087, 0.005)),
            Vector((side * 0.047, -0.077, 0.012)),
        ]
        lid_world = [hc + rot_m @ p for p in lid_local]
        parts.append(create_tube(f"Cat_ClosedEyeSeam_{side}", lid_world, [0.0018, 0.0026, 0.0016], mats["cat_eyelid"], col, ring_verts=8))

    # 薄壁內凹三角形耳朵 + 粉紅耳內 + 白色耳毛簇
    for side in (-1, 1):
        ear_loc = hc + rot_m @ Vector((side * 0.048, -0.004, 0.056))
        ear_local_rot = Euler((math.radians(-6), side * math.radians(24), side * math.radians(16)), "XYZ").to_matrix()
        ear_rot = (rot_m @ ear_local_rot).to_euler()
        parts.extend(
            build_concave_cat_ear(
                f"Cat_Ear_{side}", ear_loc, ear_rot, side, mats["cat_tabby"], mats["cat_inner_ear"], mats["cat_whisker"], col
            )
        )

    # 5 對 Bézier Curves 細長微垂白色鬍鬚
    parts.extend(create_bezier_whiskers(head_center, head_rot, mats["cat_whisker"], col))

    # 4. 順身體外側自然捲曲貼合電視頂面的長毛尾巴
    tail_pts = [
        (cx - 0.195, cy - 0.015, cz + 0.036),
        (cx - 0.245, cy - 0.065, cz + 0.024),
        (cx - 0.235, cy - 0.135, cz + 0.021),
        (cx - 0.165, cy - 0.175, cz + 0.020),
        (cx - 0.075, cy - 0.185, cz + 0.018),
        (cx - 0.010, cy - 0.170, cz + 0.016),
    ]
    tail_radii = [0.030, 0.027, 0.025, 0.023, 0.020, 0.014]
    parts.append(create_tube("Cat_CurledTail", tail_pts, tail_radii, mats["cat_tabby"], col, ring_verts=14))

    join_objects(parts, "Cat", origin_world_pos=(cx, cy, cz))


# ------------------------------------------------------------------------------
# 2. 寫實復古 CRT 電視機與獨立玻璃曲面螢幕（CRT_TV + TV_Screen）
# ------------------------------------------------------------------------------
def create_convex_tv_screen(name, width, height, bulge, location, mat, col):
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    obj = bpy.data.objects.new(name, mesh)
    link_to_collection(obj, col)

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    nx, nz = 14, 10
    grid = []

    for iz in range(nz + 1):
        v = iz / nz
        row = []
        for ix in range(nx + 1):
            u = ix / nx
            x = (u - 0.5) * width
            z = (v - 0.5) * height
            y = -bulge * math.sin(u * math.pi) * math.sin(v * math.pi)
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)

    for iz in range(nz):
        for ix in range(nx):
            face = bm.faces.new((grid[iz][ix], grid[iz][ix + 1], grid[iz + 1][ix + 1], grid[iz + 1][ix]))
            uvs = [
                (ix / nx, iz / nz),
                ((ix + 1) / nx, iz / nz),
                ((ix + 1) / nx, (iz + 1) / nz),
                (ix / nx, (iz + 1) / nz),
            ]
            for loop, uv in zip(face.loops, uvs):
                loop[uv_layer].uv = uv

    bm.to_mesh(mesh)
    bm.free()
    obj.location = location
    assign_material(obj, mat)
    set_smooth_shading(obj, True)
    return obj


def create_knurled_dial(name, radius, depth, location, body_mat, dark_mat, col):
    """帶真實金屬滾花刻度與外圈指針的復古大型調頻旋鈕"""
    dx, dy, dz = location
    parts = [
        create_cylinder(f"{name}_Skirt", radius * 1.18, 0.008, (dx, dy + 0.010, dz), dark_mat, col, rotation=(math.radians(90), 0, 0), vertices=28, bevel_width=0.002),
        create_cylinder(f"{name}_Core", radius, depth, (dx, dy, dz), body_mat, col, rotation=(math.radians(90), 0, 0), vertices=28, bevel_width=0.004),
    ]
    # 16 道金屬滾花刻度齒
    for k in range(16):
        ang = (2.0 * math.pi * k) / 16
        rx = dx + math.cos(ang) * (radius - 0.001)
        rz = dz + math.sin(ang) * (radius - 0.001)
        parts.append(
            create_box(
                f"{name}_Knurl_{k}",
                (0.003, depth * 0.78, 0.003),
                (rx, dy, rz),
                body_mat,
                col,
                rotation=(0, ang, 0),
                bevel_width=0.0005,
            )
        )
    # 中央指示凹槽線
    parts.append(create_box(f"{name}_Ptr", (0.004, 0.004, radius * 0.9), (dx, dy - depth / 2 - 0.001, dz + radius * 0.35), dark_mat, col, bevel_width=0.0008))
    return parts


def build_realistic_crt_tv(col, mats, cabinet_top_z):
    tx, ty, tz = -0.20, 1.32, cabinet_top_z
    parts = []

    # 橡膠減震底座
    for fx in (-0.31, 0.31):
        for fy in (-0.18, 0.18):
            parts.append(create_cylinder(f"TV_Foot_{fx}_{fy}", 0.038, 0.022, (tx + fx, ty + fy, tz + 0.011), mats["tv_bezel"], col, vertices=18, bevel_width=0.004))

    # 胡桃木／復古奶茶棕主外殼（真實頂部微弧平整面供貓咪趴臥，Z: tz+0.02 -> tz+0.70）
    parts.append(
        create_box("TV_MainCabinet", (0.88, 0.44, 0.68), (tx, ty - 0.03, tz + 0.36), mats["tv_shell"], col, bevel_width=0.028, bevel_segments=4)
    )
    # 後方真實弧形映像管散熱背蓋 + 格柵散熱孔
    parts.append(
        create_box("TV_RearHousing", (0.68, 0.24, 0.52), (tx, ty + 0.23, tz + 0.36), mats["tv_rear"], col, bevel_width=0.036, bevel_segments=4)
    )
    parts.append(
        create_sphere("TV_RearTubeBulge", 0.24, (tx, ty + 0.28, tz + 0.36), mats["tv_rear"], col, scale=(1.12, 0.65, 0.88), segs=24, rings=14)
    )
    for vz in range(5):
        parts.append(
            create_box(f"TV_RearVent_{vz}", (0.48, 0.016, 0.012), (tx, ty + 0.345, tz + 0.46 + vz * 0.028), mats["tv_bezel"], col, bevel_width=0.002)
        )

    # 前方深灰內凹塑膠螢幕框架
    bezel_y = ty - 0.244
    bezel_cx = tx - 0.095
    bezel_cz = tz + 0.365
    parts.append(create_box("TV_BezelPlate", (0.60, 0.032, 0.49), (bezel_cx, bezel_y, bezel_cz), mats["tv_bezel"], col, bevel_width=0.012))
    for bz in (-0.242, 0.242):
        parts.append(create_box(f"TV_TrimH_{bz}", (0.63, 0.036, 0.026), (bezel_cx, bezel_y - 0.016, bezel_cz + bz), mats["tv_shell"], col, bevel_width=0.007))
    for bx in (-0.305, 0.305):
        parts.append(create_box(f"TV_TrimV_{bx}", (0.026, 0.036, 0.51), (bezel_cx + bx, bezel_y - 0.016, bezel_cz), mats["tv_shell"], col, bevel_width=0.007))

    # 右側金屬與深灰控制面板
    panel_x = tx + 0.320
    panel_y = ty - 0.248
    parts.append(create_box("TV_CtrlPanel", (0.155, 0.024, 0.51), (panel_x, panel_y, bezel_cz), mats["tv_bezel"], col, bevel_width=0.006))

    # 兩個帶滾花刻度的金屬大型調頻旋鈕
    parts.extend(create_knurled_dial("TV_DialVHF", 0.033, 0.026, (panel_x, panel_y - 0.020, tz + 0.545), mats["knob_metal"], mats["tv_bezel"], col))
    parts.extend(create_knurled_dial("TV_DialUHF", 0.033, 0.026, (panel_x, panel_y - 0.020, tz + 0.450), mats["knob_metal"], mats["tv_bezel"], col))

    # 電源按鍵與帶金屬圈的小型發光 LED 指示燈
    parts.append(create_box("TV_PowerButton", (0.034, 0.022, 0.020), (panel_x - 0.026, panel_y - 0.018, tz + 0.365), mats["chrome_metal"], col, bevel_width=0.004))
    parts.append(create_torus("TV_LedBezel", 0.011, 0.0025, (panel_x + 0.034, panel_y - 0.014, tz + 0.365), mats["chrome_metal"], col, rotation=(math.radians(90), 0, 0), maj_seg=16, min_seg=6))
    parts.append(create_sphere("TV_PowerLED", 0.0085, (panel_x + 0.034, panel_y - 0.016, tz + 0.365), mats["tv_led"], col, segs=12, rings=8))

    # 實體立體網格喇叭孔（7 條水平格柵 + 背後深槽）
    parts.append(create_box("TV_SpeakerBack", (0.115, 0.010, 0.175), (panel_x, panel_y - 0.010, tz + 0.225), mats["vhs_abs"], col, bevel_width=0.002))
    for i in range(7):
        parts.append(create_box(f"TV_SpeakerBar_{i}", (0.118, 0.012, 0.009), (panel_x, panel_y - 0.015, tz + 0.155 + i * 0.023), mats["knob_metal"], col, bevel_width=0.002))

    # 頂部兩根可伸縮三段式鍍鉻金屬 V 型天線（靠後配置，完全不干擾貓咪）
    ant_x, ant_y = tx + 0.24, ty + 0.12
    parts.append(create_cylinder("TV_AntBase", 0.036, 0.024, (ant_x, ant_y, tz + 0.708), mats["tv_bezel"], col, vertices=18, bevel_width=0.004))
    for side in (-1, 1):
        tilt_x = math.radians(15)
        tilt_y = side * math.radians(27)
        rot_m = Euler((tilt_x, tilt_y, 0), "XYZ").to_matrix()
        base_v = Vector((ant_x + side * 0.012, ant_y, tz + 0.715))
        # 三節伸縮鍍鉻管
        seg_specs = [(0.0062, 0.15, 0.075), (0.0046, 0.15, 0.215), (0.0032, 0.14, 0.345)]
        for s_i, (r, h, mid) in enumerate(seg_specs):
            pos = base_v + rot_m @ Vector((0, 0, mid))
            parts.append(create_cylinder(f"TV_AntSeg_{side}_{s_i}", r, h, pos, mats["chrome_metal"], col, rotation=(tilt_x, tilt_y, 0), vertices=12, bevel_width=0.0))
        tip_pos = base_v + rot_m @ Vector((0, 0, 0.422))
        parts.append(create_sphere(f"TV_AntTip_{side}", 0.012, tip_pos, mats["chrome_metal"], col, segs=12, rings=8))

    join_objects(parts, "CRT_TV", origin_world_pos=(tx, ty, tz))

    # 獨立玻璃曲面螢幕 TV_Screen
    create_convex_tv_screen(
        name="TV_Screen",
        width=0.54,
        height=0.42,
        bulge=0.026,
        location=(bezel_cx, bezel_y - 0.020, bezel_cz),
        mat=mats["tv_screen"],
        col=col,
    )

    return tz + 0.70


# ------------------------------------------------------------------------------
# 3. 寫實胡桃木矮櫃與高細節 VHS 錄影帶（Tape_25 / Tape_45 / Tape_5）
# ------------------------------------------------------------------------------
def build_cabinet_and_props(col, mats):
    cx, cy = -0.20, 1.32
    w, d = 2.44, 0.80
    leg_h = 0.24
    body_h = 0.50
    top_t = 0.040
    top_z = leg_h + body_h + top_t  # 0.780
    parts = []

    # 微向外斜開的圓錐形胡桃實木櫃腳 + 黃銅腳套
    leg_coords = [
        (cx - w / 2 + 0.16, cy - d / 2 + 0.13, math.radians(-5.5), math.radians(5.5)),
        (cx + w / 2 - 0.16, cy - d / 2 + 0.13, math.radians(-5.5), math.radians(-5.5)),
        (cx - w / 2 + 0.16, cy + d / 2 - 0.13, math.radians(5.5), math.radians(5.5)),
        (cx + w / 2 - 0.16, cy + d / 2 - 0.13, math.radians(5.5), math.radians(-5.5)),
    ]
    for i, (lx, ly, rx, ry) in enumerate(leg_coords):
        parts.append(create_cone(f"Cab_Leg_{i}", 0.020, 0.036, leg_h, (lx, ly, leg_h / 2), mats["walnut_cabinet"], col, rotation=(rx, ry, 0), vertices=18, bevel_width=0.004))
        parts.append(create_cone(f"Cab_Ferrule_{i}", 0.021, 0.026, 0.052, (lx, ly, 0.026), mats["brass_brushed"], col, rotation=(rx, ry, 0), vertices=18, bevel_width=0.002))

    # 櫃體箱身與微倒角頂板
    parts.append(create_box("Cab_Body", (w - 0.06, d - 0.06, body_h), (cx, cy, leg_h + body_h / 2), mats["walnut_cabinet"], col, bevel_width=0.012, bevel_segments=3))
    parts.append(create_box("Cab_TopSlab", (w + 0.04, d + 0.04, top_t), (cx, cy, leg_h + body_h + top_t / 2), mats["walnut_cabinet"], col, bevel_width=0.010, bevel_segments=3))

    # 左右雙抽屜（明確陰影接縫）+ 古銅色長條拉手
    front_y = cy - d / 2 + 0.022
    for side in (-1, 1):
        dx = cx + side * 0.79
        # 背後深色接縫陰影槽
        parts.append(create_box(f"Cab_ShadowGap_{side}", (0.71, 0.016, 0.44), (dx, front_y + 0.006, leg_h + body_h / 2), mats["vhs_abs"], col, bevel_width=0.002))
        for r_i, dz in enumerate((-0.11, 0.11)):
            parts.append(create_box(f"Cab_Drawer_{side}_{r_i}", (0.68, 0.028, 0.195), (dx, front_y - 0.006, leg_h + body_h / 2 + dz), mats["walnut_cabinet"], col, bevel_width=0.006))
            # 古銅色長條拉手（兩支腳座 + 橫桿）
            hy = front_y - 0.030
            hz = leg_h + body_h / 2 + dz
            parts.append(create_cylinder(f"Cab_PullBar_{side}_{r_i}", 0.007, 0.135, (dx, hy, hz), mats["bronze_antique"], col, rotation=(0, math.radians(90), 0), vertices=14, bevel_width=0.002))
            for px in (-0.055, 0.055):
                parts.append(create_cylinder(f"Cab_PullFoot_{side}_{r_i}_{px}", 0.006, 0.022, (dx + px, hy + 0.010, hz), mats["bronze_antique"], col, rotation=(math.radians(90), 0, 0), vertices=10, bevel_width=0.001))

    # 中央內凹開放式器材格層 + 復古 VCR 錄放影機
    parts.append(create_box("Cab_MediaBay", (0.76, 0.06, 0.43), (cx, front_y + 0.024, leg_h + body_h / 2), mats["tv_bezel"], col, bevel_width=0.005))
    parts.append(create_box("Cab_MediaShelf", (0.74, 0.09, 0.024), (cx, front_y + 0.008, leg_h + body_h / 2 - 0.015), mats["walnut_cabinet"], col, bevel_width=0.004))
    parts.append(create_box("Cab_VCR_Deck", (0.66, 0.06, 0.125), (cx, front_y - 0.006, leg_h + body_h / 2 + 0.095), mats["tv_rear"], col, bevel_width=0.006))
    parts.append(create_box("Cab_VCR_Flap", (0.38, 0.016, 0.058), (cx - 0.06, front_y - 0.036, leg_h + body_h / 2 + 0.098), mats["vhs_abs"], col, bevel_width=0.003))
    parts.append(create_sphere("Cab_VCR_LED", 0.007, (cx + 0.24, front_y - 0.036, leg_h + body_h / 2 + 0.100), mats["tv_led"], col, segs=10, rings=6))

    join_objects(parts, "Wood_Cabinet", origin_world_pos=(cx, cy, 0.0))

    # 矮櫃右前方小陶瓷馬克杯
    mx, my, mz = 0.88, 1.06, top_z
    mug_parts = [
        create_cylinder("Mug_Body", 0.044, 0.092, (mx, my, mz + 0.046), mats["mug_ceramic"], col, vertices=26, bevel_width=0.007),
        create_cylinder("Mug_Coffee", 0.037, 0.008, (mx, my, mz + 0.084), mats["coffee"], col, vertices=22, bevel_width=0.001),
        create_torus("Mug_Handle", 0.028, 0.007, (mx + 0.044, my, mz + 0.048), mats["mug_ceramic"], col, rotation=(math.radians(90), 0, 0), maj_seg=22, min_seg=10),
    ]
    join_objects(mug_parts, "Cozy_Mug", origin_world_pos=(mx, my, mz))

    return top_z


def build_realistic_vhs_tapes(col, mats, cabinet_top_z):
    """
    比照真實 VHS 錄影帶比例與構造（Tape_25 / Tape_45 / Tape_5）：
    霧面黑色 ABS 塑膠外殼（含側邊防滑條紋）、頂部可掀保護蓋接縫、
    霧面紙質標籤貼紙框（正側面與正面）、底部／視窗雙捲輪齒槽細節
    """
    base_x, base_y = 0.54, 1.27
    tw, td, th = 0.31, 0.175, 0.043

    specs = [
        ("Tape_5", mats["tape_5_label"], 0, math.radians(-5), (0.000, 0.000)),
        ("Tape_45", mats["tape_45_label"], 1, math.radians(6.5), (0.012, 0.008)),
        ("Tape_25", mats["tape_25_label"], 2, math.radians(-3.5), (-0.008, -0.006)),
    ]

    for tape_name, label_mat, idx, rot_z, (ox, oy) in specs:
        cx, cy = base_x + ox, base_y + oy
        cz = cabinet_top_z + th / 2 + idx * (th + 0.002)
        parts = []

        # 霧面黑色 ABS 塑膠主殼
        parts.append(create_box(f"{tape_name}_ABS", (tw, td, th), (cx, cy, cz), mats["vhs_abs"], col, bevel_width=0.0045, bevel_segments=2))

        # 頂部可掀式防塵保護蓋接縫線（位於靠後側長邊）
        parts.append(create_box(f"{tape_name}_DustFlap", (tw - 0.008, 0.032, th + 0.002), (cx, cy + td / 2 - 0.016, cz), mats["tv_bezel"], col, bevel_width=0.003))

        # 左右兩側防滑壓紋條
        for side in (-1, 1):
            for g in range(5):
                parts.append(
                    create_box(
                        f"{tape_name}_Grip_{side}_{g}",
                        (0.004, 0.008, th * 0.72),
                        (cx + side * (tw / 2 + 0.001), cy - 0.035 + g * 0.014, cz),
                        mats["tv_bezel"],
                        col,
                        bevel_width=0.0008,
                    )
                )

        # 正側面書背霧面紙質標籤貼紙框（朝 -Y 前方）
        parts.append(create_box(f"{tape_name}_SpineLabel", (tw * 0.80, 0.004, th * 0.68), (cx, cy - td / 2 - 0.0015, cz), label_mat, col, bevel_width=0.001))

        # 頂部中央紙質標籤貼紙
        parts.append(create_box(f"{tape_name}_TopLabel", (tw * 0.42, td * 0.56, 0.003), (cx, cy - 0.012, cz + th / 2 + 0.001), label_mat, col, bevel_width=0.0008))

        # 左右雙捲輪視窗與白色齒槽捲輪（上下透視皆有真實細節）
        for side in (-1, 1):
            rx = cx + side * 0.094
            ry = cy - 0.006
            # 捲輪黑磁帶外圈
            parts.append(create_cylinder(f"{tape_name}_TapeSpool_{side}", 0.034, 0.006, (rx, ry, cz + th / 2 - 0.001), mats["vhs_tape_ribbon"], col, vertices=20, bevel_width=0.001))
            # 白色塑膠捲輪核心與齒槽
            parts.append(create_torus(f"{tape_name}_ReelRing_{side}", 0.016, 0.004, (rx, ry, cz + th / 2 + 0.002), mats["vhs_reel"], col, maj_seg=18, min_seg=8))
            for tooth in range(6):
                ang = (2.0 * math.pi * tooth) / 6
                parts.append(
                    create_box(
                        f"{tape_name}_Tooth_{side}_{tooth}",
                        (0.003, 0.008, 0.005),
                        (rx + math.cos(ang) * 0.010, ry + math.sin(ang) * 0.010, cz + th / 2 + 0.002),
                        mats["vhs_reel"],
                        col,
                        rotation=(0, 0, ang),
                        bevel_width=0.0005,
                    )
                )

        tape_obj = join_objects(parts, tape_name, origin_world_pos=(cx, cy, cz))
        tape_obj.rotation_euler = (0.0, 0.0, rot_z)


# ------------------------------------------------------------------------------
# 4. 寫實復古百褶檯燈（Lamp）：大理石黃銅底座 + 拉絲彎桿 + 28 褶微透光棉麻燈罩 + 金屬拉繩
# ------------------------------------------------------------------------------
def create_realistic_pleated_shade(name, top_r, bottom_r, height, pleats, location, mat, col):
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    obj = bpy.data.objects.new(name, mesh)
    link_to_collection(obj, col)

    bm = bmesh.new()
    segs_ang = pleats * 4
    segs_z = 8
    rings = []

    for iz in range(segs_z + 1):
        v = iz / segs_z
        base_r = bottom_r * (1.0 - v) + top_r * v
        z = v * height
        # 真實折紙感百褶深度（下方較深、頂部微收斂）
        pleat_amp = 0.011 * (1.0 - 0.52 * v)
        ring = []
        for ia in range(segs_ang):
            ang = (2.0 * math.pi * ia) / segs_ang
            # 三角波平滑混合呈現清晰布面百褶稜線
            wave = math.sin(ang * pleats) + 0.22 * math.sin(ang * pleats * 3)
            r = base_r + wave * pleat_amp
            ring.append(bm.verts.new((r * math.cos(ang), r * math.sin(ang), z)))
        rings.append(ring)

    for iz in range(segs_z):
        r1, r2 = rings[iz], rings[iz + 1]
        for ia in range(segs_ang):
            ian = (ia + 1) % segs_ang
            bm.faces.new((r1[ia], r1[ian], r2[ian], r2[ia]))

    bm.to_mesh(mesh)
    bm.free()

    solid = obj.modifiers.new(name="CottonShadeThick", type="SOLIDIFY")
    solid.thickness = 0.0045
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=solid.name)

    obj.location = location
    assign_material(obj, mat)
    set_smooth_shading(obj, True)
    return obj


def build_realistic_lamp(col, mats, cabinet_top_z):
    lx, ly, lz = -1.08, 1.36, cabinet_top_z
    parts = []

    # 厚重大理石圓形底座 + 上下黃銅飾環
    parts.append(create_cylinder("Lamp_BrassFoot", 0.122, 0.014, (lx, ly, lz + 0.007), mats["brass_brushed"], col, vertices=32, bevel_width=0.004))
    parts.append(create_cylinder("Lamp_MarblePlinth", 0.114, 0.036, (lx, ly, lz + 0.032), mats["lamp_marble"], col, vertices=32, bevel_width=0.006))
    parts.append(create_cylinder("Lamp_BrassCollar", 0.044, 0.022, (lx, ly, lz + 0.060), mats["brass_brushed"], col, vertices=24, bevel_width=0.004))

    # 弧形拉絲黃銅燈桿
    stem_pts = [
        (lx, ly, lz + 0.068),
        (lx - 0.025, ly + 0.032, lz + 0.20),
        (lx - 0.035, ly + 0.048, lz + 0.36),
        (lx - 0.010, ly + 0.035, lz + 0.49),
        (lx + 0.040, ly - 0.025, lz + 0.55),
        (lx + 0.055, ly - 0.060, lz + 0.50),
    ]
    parts.append(create_tube("Lamp_BrassNeck", stem_pts, 0.010, mats["brass_brushed"], col, ring_verts=16))

    hx, hy, hz = lx + 0.055, ly - 0.060, lz + 0.345

    # 28 褶微透光粗織棉麻百褶圓錐燈罩 + 上下包邊布圈
    parts.append(create_realistic_pleated_shade("Lamp_PleatedShade", 0.068, 0.185, 0.195, 28, (hx, hy, hz), mats["lamp_shade"], col))
    parts.append(create_torus("Lamp_TopTrim", 0.068, 0.005, (hx, hy, hz + 0.195), mats["brass_brushed"], col, maj_seg=28, min_seg=8))
    parts.append(create_sphere("Lamp_Finial", 0.018, (hx, hy, hz + 0.212), mats["brass_brushed"], col, segs=16, rings=10))
    parts.append(create_sphere("Lamp_Bulb", 0.038, (hx, hy, hz + 0.082), mats["lamp_bulb"], col, segs=16, rings=10))

    # 金屬珠鏈小拉繩開關
    for b_i in range(9):
        parts.append(
            create_sphere(
                f"Lamp_ChainBead_{b_i}",
                0.0038,
                (hx + 0.044, hy - 0.032, hz + 0.015 - b_i * 0.011),
                mats["brass_brushed"],
                col,
                segs=8,
                rings=6,
            )
        )
    parts.append(create_cone("Lamp_PullAcorn", 0.007, 0.009, 0.022, (hx + 0.044, hy - 0.032, hz - 0.095), mats["brass_brushed"], col, vertices=14, bevel_width=0.003))

    join_objects(parts, "Lamp", origin_world_pos=(lx, ly, lz))
    return (hx, hy, hz + 0.072)


# ------------------------------------------------------------------------------
# 5. 寫實素燒紅陶盆栽與植物（含接水盤、低於盆緣泥土、中心向上抽出莖葉，嚴禁穿模！）
# ------------------------------------------------------------------------------
def create_botanical_leaf(name, length, width, arch, location, rotation, mat, col):
    """帶自然波浪葉緣、中央中肋凸起與側脈起伏的寫實琴葉榕／龜背竹大葉片"""
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    obj = bpy.data.objects.new(name, mesh)
    link_to_collection(obj, col)

    bm = bmesh.new()
    segs_l, segs_w = 10, 6
    grid = []

    for il in range(segs_l + 1):
        t = il / segs_l
        # 琴葉榕／寬心形自然輪廓 + 柔和波浪葉緣
        base_prof = math.sin(math.pow(t, 0.72) * math.pi)
        wavy_edge = 1.0 + 0.08 * math.sin(t * 4.0 * math.pi)
        half_w = (width * 0.5) * max(0.04, base_prof * wavy_edge)
        y = t * length
        z_arch = math.sin(t * math.pi) * arch - (t ** 2) * arch * 1.15

        row = []
        for iw in range(segs_w + 1):
            u = (iw / segs_w) * 2.0 - 1.0
            x = u * half_w
            # 中肋凹溝 + 側葉脈微微凹凸起伏
            midrib = -0.011 * math.exp(-((u / 0.25) ** 2)) * base_prof
            lateral_veins = 0.0045 * math.sin(t * 8.0 * math.pi - abs(u) * 2.6) * base_prof * (1.0 - abs(u) * 0.4)
            cup = 0.012 * (u * u) * base_prof
            row.append(bm.verts.new((x, y, z_arch + midrib + lateral_veins + cup)))
        grid.append(row)

    for il in range(segs_l):
        for iw in range(segs_w):
            bm.faces.new((grid[il][iw], grid[il][iw + 1], grid[il + 1][iw + 1], grid[il + 1][iw]))

    bm.to_mesh(mesh)
    bm.free()

    solid = obj.modifiers.new(name="BotanicalLeafThick", type="SOLIDIFY")
    solid.thickness = 0.0045
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=solid.name)

    obj.location = location
    obj.rotation_euler = rotation
    assign_material(obj, mat)
    set_smooth_shading(obj, True)
    return obj


def build_realistic_potted_plant(col, mats):
    px, py = -1.96, 1.32
    parts = []

    # 1. 同材質素燒紅陶接水盤 (Z: 0.0 -> 0.048)
    parts.append(create_cone("Plant_Saucer", 0.215, 0.245, 0.046, (px, py, 0.023), mats["terracotta"], col, vertices=32, bevel_width=0.006))

    # 2. 素燒紅陶花盆主體（置於接水盤上 Z: 0.032 -> 0.432）+ 厚實盆唇
    pot_base_z = 0.032
    pot_h = 0.40
    rim_top_z = pot_base_z + pot_h  # 0.432
    parts.append(create_cone("Plant_PotOuter", 0.175, 0.250, pot_h, (px, py, pot_base_z + pot_h / 2), mats["terracotta"], col, vertices=32, bevel_width=0.008))
    parts.append(create_torus("Plant_PotRim", 0.246, 0.026, (px, py, rim_top_z - 0.014), mats["terracotta"], col, maj_seg=32, min_seg=12))

    # 3. 低於盆緣的深褐色顆粒感泥土層（Z = 0.375，明顯低於盆緣 0.432）
    soil_z = 0.375
    parts.append(create_cylinder("Plant_SoilBed", 0.222, 0.045, (px, py, soil_z - 0.018), mats["soil"], col, vertices=28, bevel_width=0.006))

    # 4. 所有主莖嚴格從泥土中心半徑 <= 0.06m 處垂直抽出，升高超過盆緣 (0.48+) 後才向外舒展（絕對不穿盆壁！）
    leaf_specs = [
        (math.radians(-70), 0.72, 0.36, 0.27, 0.08, 0.26, mats["leaf_deep"]),
        (math.radians(-130), 0.56, 0.32, 0.24, 0.07, 0.22, mats["leaf_mid"]),
        (math.radians(-18), 0.64, 0.34, 0.25, 0.08, 0.25, mats["leaf_mid"]),
        (math.radians(42), 0.80, 0.35, 0.26, 0.09, 0.22, mats["leaf_deep"]),
        (math.radians(115), 0.74, 0.31, 0.24, 0.08, 0.20, mats["leaf_fresh"]),
        (math.radians(-92), 0.88, 0.30, 0.23, 0.07, 0.16, mats["leaf_fresh"]),
        (math.radians(-45), 0.46, 0.24, 0.19, 0.06, 0.24, mats["leaf_fresh"]),
    ]

    for idx, (ang, stem_h, l_len, l_wid, arch, reach, l_mat) in enumerate(leaf_specs):
        dx, dy = math.cos(ang), math.sin(ang)
        # 起點嚴格在泥土中心區域 (r <= 0.045)
        p0 = (px + dx * 0.032, py + dy * 0.032, soil_z - 0.01)
        # 先垂直抽高至盆緣以上 (Z = rim_top_z + 0.08)，保證 0 穿模
        p1 = (px + dx * 0.065, py + dy * 0.065, rim_top_z + stem_h * 0.28)
        p2 = (px + dx * (reach * 0.62), py + dy * (reach * 0.62), rim_top_z + stem_h * 0.68)
        p3 = (px + dx * reach, py + dy * reach, rim_top_z + stem_h)

        parts.append(
            create_tube(
                f"Plant_Stem_{idx}",
                [p0, p1, p2, p3],
                [0.014, 0.012, 0.0095, 0.007],
                mats["leaf_deep"],
                col,
                ring_verts=10,
            )
        )
        parts.append(
            create_botanical_leaf(
                f"Plant_Leaf_{idx}",
                length=l_len,
                width=l_wid,
                arch=arch,
                location=p3,
                rotation=(math.radians(-16), 0, ang - math.pi / 2.0),
                mat=l_mat,
                col=col,
            )
        )

    join_objects(parts, "Potted_Plant", origin_world_pos=(px, py, 0.0))


def build_realistic_mini_succulent(name, location, scale_f, mats, col, parent=None):
    px, py, pz = location
    s = scale_f
    parts = [
        create_cone(f"{name}_Pot", 0.042 * s, 0.056 * s, 0.082 * s, (px, py, pz + 0.041 * s), mats["terracotta"], col, vertices=22, bevel_width=0.004 * s),
        create_cylinder(f"{name}_Soil", 0.048 * s, 0.012 * s, (px, py, pz + 0.074 * s), mats["soil"], col, vertices=18, bevel_width=0.002 * s),
    ]
    for layer, (cnt, rad, z_off, tilt, lr) in enumerate(
        [(8, 0.026 * s, 0.088 * s, 0.68, 0.021 * s), (6, 0.013 * s, 0.104 * s, 0.34, 0.016 * s), (4, 0.005 * s, 0.114 * s, 0.14, 0.011 * s)]
    ):
        for i in range(cnt):
            ang = (2.0 * math.pi * i) / cnt + layer * 0.45
            parts.append(
                create_sphere(
                    f"{name}_Rosette_{layer}_{i}",
                    lr,
                    (px + math.cos(ang) * rad, py + math.sin(ang) * rad, pz + z_off),
                    mats["succulent"],
                    col,
                    scale=(1.42, 0.78, 0.48),
                    rotation=(tilt * math.sin(ang), -tilt * math.cos(ang), ang),
                    segs=12,
                    rings=8,
                )
            )
    return join_objects(parts, name, origin_world_pos=(px, py, pz), parent=parent)


# ------------------------------------------------------------------------------
# 6. 寫實實木多格窗戶、有機抓褶垂地亞麻窗簾、拼花木地板、編織厚地毯與空間硬體
# ------------------------------------------------------------------------------
def create_organic_linen_curtain(name, width, height, location, seed_phase, mat, col):
    """
    徹底消除塑料感：以多重非週期波浪諧波打造不規則有機垂墜布褶，下擺自然貼近地板微張
    """
    mesh = bpy.data.meshes.new(f"{name}_Mesh")
    obj = bpy.data.objects.new(name, mesh)
    link_to_collection(obj, col)

    bm = bmesh.new()
    nx, nz = 40, 26
    grid = []

    for iz in range(nz + 1):
        v = iz / nz  # 0 (底部近地板) -> 1 (頂部吊環)
        z = (v - 0.5) * height
        # 下擺自然重力舒展微寬，中段極輕微收斂
        drape_spread = 1.0 + 0.14 * ((1.0 - v) ** 1.4)

        row = []
        for ix in range(nx + 1):
            u = ix / nx
            # 不規則有機皺褶：三組不同頻率與相位疊加
            fold_primary = math.sin(u * 5.2 * 2.0 * math.pi + seed_phase)
            fold_secondary = 0.45 * math.sin(u * 2.7 * 2.0 * math.pi + seed_phase * 1.9 + v * 1.2)
            fold_micro = 0.20 * math.sin(u * 8.5 * 2.0 * math.pi - v * 2.4)
            depth_amp = 0.036 + 0.022 * (1.0 - v)

            x = (u - 0.5) * width * drape_spread + 0.008 * math.sin(v * 3.1 + seed_phase)
            y = (fold_primary + fold_secondary + fold_micro) * depth_amp
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)

    for iz in range(nz):
        for ix in range(nx):
            bm.faces.new((grid[iz][ix], grid[iz][ix + 1], grid[iz + 1][ix + 1], grid[iz + 1][ix]))

    bm.to_mesh(mesh)
    bm.free()

    solid = obj.modifiers.new(name="LinenThick", type="SOLIDIFY")
    solid.thickness = 0.007
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=solid.name)

    obj.location = location
    assign_material(obj, mat)
    set_smooth_shading(obj, True)
    return obj


def build_realistic_room_and_window(col, mats):
    # 1. 淺胡桃木長條拼花實木地板（實體拼接木板＋真實接縫微倒角，Roughness 0.45 保留柔光反射）
    plank_parts = []
    plank_w = 0.24
    plank_len = 1.65
    plank_t = 0.04
    for row_i in range(26):
        px = -2.85 + row_i * (plank_w + 0.003)
        stagger = (row_i % 3) * 0.55
        for seg_i in range(4):
            py = -2.8 + stagger + seg_i * (plank_len + 0.003)
            plank_parts.append(
                create_box(
                    f"FloorPlank_{row_i}_{seg_i}",
                    (plank_w, plank_len, plank_t),
                    (px, py, -plank_t / 2),
                    mats["floor_walnut"],
                    col,
                    bevel_width=0.003,
                    bevel_segments=1,
                )
            )
    join_objects(plank_parts, "Floor", origin_world_pos=(0.0, 0.0, 0.0))

    # 2. 奶油米白色粗麻編織圓形厚地毯
    rug_parts = [
        create_cylinder("Rug_Core", 1.20, 0.024, (-0.10, -0.45, 0.012), mats["rug_jute"], col, vertices=48, bevel_width=0.010)
    ]
    for i, r_val in enumerate((0.28, 0.48, 0.68, 0.88, 1.06, 1.18)):
        rug_parts.append(
            create_torus(
                f"Rug_Cord_{i}",
                r_val,
                0.012,
                (-0.10, -0.45, 0.018),
                mats["rug_jute_alt"] if i % 2 == 0 else mats["rug_jute"],
                col,
                maj_seg=44,
                min_seg=10,
            )
        )
    join_objects(rug_parts, "Woven_Cream_Rug", origin_world_pos=(-0.10, -0.45, 0.0))

    # 3. 奶油白微霧面乳膠漆牆面（左牆 + 開窗後牆）
    wall_h = 3.8
    wall_t = 0.22
    back_y = 1.90
    left_x = -2.65
    right_edge = 3.25
    back_yc = back_y + wall_t / 2

    create_box("Wall_Left", (wall_t, 5.4, wall_h), (left_x - wall_t / 2, -0.15, wall_h / 2), mats["cream_wall"], col, bevel_width=0.006)

    # 窗洞區間
    win_l, win_r = 0.92, 2.48
    win_b, win_t = 1.08, 2.74
    win_w, win_h = win_r - win_l, win_t - win_b
    win_cx, win_cz = (win_l + win_r) / 2, (win_b + win_t) / 2

    left_seg_w = win_l - (left_x - wall_t)
    create_box("Wall_Back_Left", (left_seg_w, wall_t, wall_h), ((left_x - wall_t) + left_seg_w / 2, back_yc, wall_h / 2), mats["cream_wall"], col, bevel_width=0.006)
    right_seg_w = right_edge - win_r
    create_box("Wall_Back_Right", (right_seg_w, wall_t, wall_h), (win_r + right_seg_w / 2, back_yc, wall_h / 2), mats["cream_wall"], col, bevel_width=0.006)
    create_box("Wall_Back_Bottom", (win_w, wall_t, win_b), (win_cx, back_yc, win_b / 2), mats["cream_wall"], col, bevel_width=0.006)
    top_seg_h = wall_h - win_t
    create_box("Wall_Back_Top", (win_w, wall_t, top_seg_h), (win_cx, back_yc, win_t + top_seg_h / 2), mats["cream_wall"], col, bevel_width=0.006)

    # 立體木質踢腳線（雙階線條造型）
    for b_name, size, loc in (
        ("Baseboard_Back_Low", (5.92, 0.032, 0.14), (0.28, back_y - 0.016, 0.07)),
        ("Baseboard_Back_Cap", (5.92, 0.042, 0.024), (0.28, back_y - 0.021, 0.145)),
        ("Baseboard_Left_Low", (0.032, 5.35, 0.14), (left_x + 0.016, -0.15, 0.07)),
        ("Baseboard_Left_Cap", (0.042, 5.35, 0.024), (left_x + 0.021, -0.15, 0.145)),
    ):
        create_box(b_name, size, loc, mats["baseboard"], col, bevel_width=0.005)

    # 4. 實木漆面多格窗框（帶真實厚度、內外窗台凸出邊緣與 2×2 細窗格）
    frame_d = wall_t + 0.04
    ft = 0.075
    sill_top_z = win_b + 0.048
    win_parts = [
        create_box("Win_Top", (win_w + 0.14, frame_d, ft), (win_cx, back_yc, win_t - ft / 2 + 0.01), mats["window_wood"], col, bevel_width=0.009),
        create_box("Win_Sill", (win_w + 0.28, frame_d + 0.20, 0.064), (win_cx, back_yc - 0.065, win_b + 0.016), mats["window_wood"], col, bevel_width=0.010),
        create_box("Win_Left", (ft, frame_d, win_h), (win_l + ft / 2, back_yc, win_cz), mats["window_wood"], col, bevel_width=0.009),
        create_box("Win_Right", (ft, frame_d, win_h), (win_r - ft / 2, back_yc, win_cz), mats["window_wood"], col, bevel_width=0.009),
        # 精緻窗扇內框與十字窗格（能投射清晰優雅的窗框斜影）
        create_box("Win_Mullion_V", (0.044, 0.055, win_h - 0.08), (win_cx, back_yc, win_cz), mats["window_wood"], col, bevel_width=0.006),
        create_box("Win_Mullion_H1", (win_w - 0.08, 0.055, 0.044), (win_cx, back_yc, win_cz + 0.16), mats["window_wood"], col, bevel_width=0.006),
        create_box("Win_Mullion_H2", (win_w - 0.08, 0.055, 0.036), (win_cx, back_yc, win_cz - 0.36), mats["window_wood"], col, bevel_width=0.005),
    ]
    join_objects(win_parts, "Window_Frame", origin_world_pos=(win_cx, back_yc, win_cz))

    # 窗台角落極小寫實多肉陶盆
    build_realistic_mini_succulent("Window_Succulent", (win_cx - 0.44, back_y - 0.04, sill_top_z), 0.96, mats, col)

    # 5. 雙側垂地有機波浪抓褶亞麻布窗簾 + 黑色金屬窗簾桿與金屬吊環
    rod_z = win_t + 0.16
    rod_y = back_y - 0.095
    curtain_h = rod_z - 0.055  # 下擺自然垂墜至距離地板 2.5cm 處
    curtain_parts = [
        create_cylinder("Curtain_Rod", 0.013, win_w + 0.72, (win_cx, rod_y, rod_z), mats["black_iron"], col, rotation=(0, math.radians(90), 0), vertices=18, bevel_width=0.002)
    ]
    for side in (-1, 1):
        # 桿端飾球與壁掛座
        curtain_parts.append(create_sphere(f"Curtain_Finial_{side}", 0.024, (win_cx + side * (win_w / 2 + 0.37), rod_y, rod_z), mats["brass_brushed"], col, segs=14, rings=10))
        curtain_parts.append(create_box(f"Curtain_Bracket_{side}", (0.018, 0.10, 0.032), (win_cx + side * (win_w / 2 + 0.28), rod_y + 0.045, rod_z), mats["black_iron"], col, bevel_width=0.003))

        # 雙側垂地有機褶皺亞麻窗簾
        panel_cx = win_cx + side * (win_w / 2 + 0.08)
        curtain_parts.append(
            create_organic_linen_curtain(
                f"Curtain_Linen_{side}",
                width=0.52,
                height=curtain_h,
                location=(panel_cx, rod_y - 0.010, rod_z - 0.030 - curtain_h / 2),
                seed_phase=0.6 if side < 0 else 2.1,
                mat=mats["curtain_linen"],
                col=col,
            )
        )
        # 頂部 6 個金屬吊環掛於窗簾桿
        for r_i in range(6):
            rx = panel_cx - 0.22 + r_i * 0.088
            curtain_parts.append(
                create_torus(
                    f"Curtain_Ring_{side}_{r_i}",
                    0.020,
                    0.0035,
                    (rx, rod_y, rod_z - 0.006),
                    mats["brass_brushed"],
                    col,
                    rotation=(0, math.radians(90), 0),
                    maj_seg=18,
                    min_seg=8,
                )
            )
    join_objects(curtain_parts, "Window_Curtains", origin_world_pos=(win_cx, rod_y, win_cz))

    # 窗外柔和天空板（關閉陰影投射，確保午後陽光 Sun Light 能毫無阻礙地投射窗框斜影入室）
    sky_bg = create_box("Window_SkyBackdrop", (4.5, 0.04, 3.6), (win_cx, back_y + 2.2, win_cz + 0.1), mats["sky_backdrop"], col, bevel_width=0.0)
    if hasattr(sky_bg, "visible_shadow"):
        sky_bg.visible_shadow = False

    # 後牆左側復古胡桃木框畫
    ax, ay, az = -1.26, back_y - 0.024, 2.15
    art_parts = [
        create_box("Art_Frame", (0.64, 0.038, 0.80), (ax, ay, az), mats["walnut_cabinet"], col, bevel_width=0.007),
        create_box("Art_Canvas", (0.55, 0.012, 0.71), (ax, ay - 0.015, az), mats["art_canvas"], col, bevel_width=0.002),
        create_cylinder("Art_Sun", 0.082, 0.006, (ax + 0.09, ay - 0.021, az + 0.13), mats["art_ochre"], col, rotation=(math.radians(90), 0, 0), vertices=24, bevel_width=0.002),
        create_box("Art_Hill1", (0.53, 0.008, 0.22), (ax, ay - 0.020, az - 0.18), mats["art_umber"], col, bevel_width=0.003),
        create_box("Art_Hill2", (0.53, 0.010, 0.13), (ax, ay - 0.023, az - 0.26), mats["art_moss"], col, bevel_width=0.003),
    ]
    join_objects(art_parts, "Vintage_Wall_Art", origin_world_pos=(ax, ay, az))


# ------------------------------------------------------------------------------
# 7. 寫實左牆胡桃木壁掛書架（Wall_Bookshelf）與布面精裝筆記本（Book_Sample_1~3）
# ------------------------------------------------------------------------------
def create_realistic_notebook(name, height, depth, thickness, location, cover_mat, mats, col, rotation=(0, 0, 0), parent=None):
    """寫實布面精裝筆記本：布面硬封、圓弧凸起書背、內縮米黃書頁厚度"""
    cx, cy, cz = location
    cover_t = 0.005
    overhang = 0.007
    page_t = max(0.014, thickness - cover_t * 2)
    z_mid = cz + height / 2.0

    parts = [
        # 略微內縮的米黃色紙頁區塊
        create_box(f"{name}_Pages", (depth - overhang, page_t, height - overhang * 2), (cx - overhang * 0.5, cy, z_mid), mats["book_pages"], col, bevel_width=0.0015),
        # 前後布面硬書封
        create_box(f"{name}_CoverL", (depth, cover_t, height), (cx, cy - page_t / 2 - cover_t / 2, z_mid), cover_mat, col, bevel_width=0.002),
        create_box(f"{name}_CoverR", (depth, cover_t, height), (cx, cy + page_t / 2 + cover_t / 2, z_mid), cover_mat, col, bevel_width=0.002),
        # 圓弧書背（面向 +X 室內側）
        create_cylinder(f"{name}_Spine", thickness * 0.52, height, (cx + depth / 2 - 0.002, cy, z_mid), cover_mat, col, vertices=18, bevel_width=0.0025),
    ]
    # 書背精緻燙金凸起線條
    for bz in (cz + height * 0.22, cz + height * 0.78):
        parts.append(create_cylinder(f"{name}_Band_{bz:.2f}", thickness * 0.56, 0.008, (cx + depth / 2 - 0.001, cy, bz), mats["brass_brushed"], col, vertices=18, bevel_width=0.0015))

    book = join_objects(parts, name, origin_world_pos=(cx, cy, cz), parent=parent)
    if any(r != 0 for r in rotation):
        book.rotation_euler = Euler(rotation, "XYZ")
    return book


def build_realistic_wall_bookshelf(col, mats):
    """
    左牆（X = -2.65）雙層平行溫潤胡桃木壁掛書架 Wall_Bookshelf：
    - 工業風霧面黃銅 L 型支架＋鎖壁螺絲細節
    - 保留平坦乾淨層板空間供 Three.js 動態排書
    """
    wall_x = -2.65
    shelf_d = 0.24
    shelf_t = 0.036
    shelf_cx = wall_x + shelf_d / 2.0  # -2.53

    shelf_root = bpy.data.objects.new("Wall_Bookshelf", None)
    shelf_root.empty_display_type = "PLAIN_AXES"
    shelf_root.empty_display_size = 0.22
    shelf_root.location = (wall_x, 0.12, 1.38)
    link_to_collection(shelf_root, col)

    # 兩層平行溫潤胡桃木一字層板（下層頂 Z = 1.400，上層頂 Z = 1.900）
    tiers = [
        ("Shelf_Lower", 0.08, 1.24, 1.382),
        ("Shelf_Upper", 0.08, 1.24, 1.882),
    ]

    for tier_name, cy, width, cz in tiers:
        board = create_box(tier_name, (shelf_d, width, shelf_t), (shelf_cx, cy, cz), mats["walnut_shelf"], col, bevel_width=0.006, bevel_segments=3)
        parent_keep_transform(board, shelf_root)

        # 工業風霧面黃銅 L 型金屬支架與鎖壁螺絲細節
        brk_parts = []
        for side in (-1, 1):
            by = cy + side * (width * 0.35)
            brk_parts.append(create_box(f"{tier_name}_BrkV_{side}", (0.012, 0.024, 0.145), (wall_x + 0.007, by, cz - shelf_t / 2 - 0.072), mats["brass_brushed"], col, bevel_width=0.0025))
            brk_parts.append(create_box(f"{tier_name}_BrkH_{side}", (shelf_d - 0.032, 0.024, 0.012), (wall_x + (shelf_d - 0.032) / 2 + 0.004, by, cz - shelf_t / 2 - 0.007), mats["brass_brushed"], col, bevel_width=0.0025))
            # 兩顆鎖壁黃銅圓頭螺絲
            for sz in (-0.045, -0.115):
                brk_parts.append(
                    create_sphere(
                        f"{tier_name}_Screw_{side}_{sz}",
                        0.0065,
                        (wall_x + 0.014, by, cz - shelf_t / 2 + sz),
                        mats["bronze_antique"],
                        col,
                        scale=(0.55, 1.0, 1.0),
                        segs=10,
                        rings=6,
                    )
                )
        join_objects(brk_parts, f"{tier_name}_BrassBrackets", origin_world_pos=(wall_x, cy, cz), parent=shelf_root)

    # 下層右角點綴一盆極小寫實多肉小陶盆（其餘空間完全保留給動態書本）
    build_realistic_mini_succulent("Shelf_MiniSucculent", (shelf_cx + 0.01, 0.56, 1.400), 0.85, mats, col, parent=shelf_root)

    # 上層右側直立＋微斜倚靠的 3 本寫實布面精裝筆記本
    upper_top_z = 1.900
    create_realistic_notebook("Book_Sample_1", 0.235, 0.175, 0.036, (shelf_cx, 0.54, upper_top_z), mats["book_orange"], mats, col, parent=shelf_root)
    create_realistic_notebook("Book_Sample_2", 0.220, 0.168, 0.034, (shelf_cx, 0.502, upper_top_z), mats["book_sage"], mats, col, parent=shelf_root)
    create_realistic_notebook(
        "Book_Sample_3",
        0.212,
        0.162,
        0.032,
        (shelf_cx, 0.448, upper_top_z),
        mats["book_blue"],
        mats,
        col,
        rotation=(math.radians(-11), 0, 0),
        parent=shelf_root,
    )


# ------------------------------------------------------------------------------
# 8. 電影級光影系統與 AgX 色調映射
# ------------------------------------------------------------------------------
def build_cinematic_lighting(col, lamp_bulb_pos):
    # 世界柔和暖色天光
    world = bpy.data.worlds.new("CinematicCozyWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = hex_to_linear_rgba("#EAE3D7")
        bg.inputs[1].default_value = 0.28

    def aim_at(obj, target):
        direction = (Vector(target) - obj.location).normalized()
        obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    # 1. 低角度溫暖午後陽光（Sun Light，穿過窗框在木地板與矮櫃投射出清晰柔和的窗框斜影）
    sun_data = bpy.data.lights.new(name="Afternoon_WindowSun", type="SUN")
    sun_data.color = hex_to_linear_rgba("#FFD9A4")[:3]
    sun_data.energy = 4.2
    sun_data.angle = math.radians(2.2)  # 清晰卻帶微柔邊的午後光影
    sun_obj = bpy.data.objects.new(name="Afternoon_WindowSun", object_data=sun_data)
    sun_obj.location = (3.4, 3.6, 2.75)
    aim_at(sun_obj, (-0.15, 0.65, 0.65))
    link_to_collection(sun_obj, col)

    # 2. 窗外天光面光（Area Light 模擬自然柔光漫射入室）
    portal_data = bpy.data.lights.new(name="Window_SoftSkyArea", type="AREA")
    portal_data.shape = "RECTANGLE"
    portal_data.size = 1.65
    portal_data.size_y = 1.70
    portal_data.color = hex_to_linear_rgba("#F5E8D5")[:3]
    portal_data.energy = 145.0
    portal_obj = bpy.data.objects.new(name="Window_SoftSkyArea", object_data=portal_data)
    portal_obj.location = (1.70, 2.45, 1.92)
    aim_at(portal_obj, (-0.30, 0.45, 0.90))
    link_to_collection(portal_obj, col)

    # 3. 檯燈 2700K 暖橘黃點光源（穿過棉麻百褶燈罩散發真實內透暖光）
    lamp_data = bpy.data.lights.new(name="Lamp_WarmPointLight", type="POINT")
    lamp_data.color = hex_to_linear_rgba("#FFB254")[:3]
    lamp_data.energy = 58.0
    lamp_data.shadow_soft_size = 0.08
    lamp_obj = bpy.data.objects.new(name="Lamp_WarmPointLight", object_data=lamp_data)
    lamp_obj.location = lamp_bulb_pos
    link_to_collection(lamp_obj, col)

    # 4. 正面極弱冷灰補光（保留深胡桃木與陰影處的電影暗部層次）
    fill_data = bpy.data.lights.new(name="Cinematic_CoolFill", type="AREA")
    fill_data.size = 3.6
    fill_data.color = hex_to_linear_rgba("#D8E1EC")[:3]
    fill_data.energy = 26.0
    fill_obj = bpy.data.objects.new(name="Cinematic_CoolFill", object_data=fill_data)
    fill_obj.location = (-1.1, -3.2, 2.2)
    aim_at(fill_obj, (-0.25, 1.20, 1.15))
    link_to_collection(fill_obj, col)

    # 開啟 AgX 電影級色調映射與曝光微調
    view_settings = bpy.context.scene.view_settings
    try:
        view_settings.view_transform = "AgX"
        if hasattr(view_settings, "look"):
            try:
                view_settings.look = "AgX - Medium High Contrast"
            except TypeError:
                pass
    except TypeError:
        try:
            view_settings.view_transform = "Filmic"
        except TypeError:
            pass
    view_settings.exposure = 0.12


# ------------------------------------------------------------------------------
# 9. 自動匯出 GLB 至 public/models/room.glb（保留材質、貼圖與層級，不含攝影機）
# ------------------------------------------------------------------------------
def export_to_glb(filepath):
    bpy.ops.object.select_all(action="DESELECT")

    for obj in bpy.context.scene.objects:
        if obj.type in {"MESH", "LIGHT", "EMPTY"}:
            obj.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=True,
    )
    print(f"[Cat & VHS] 寫實電影級場景已成功匯出至：{filepath}")


# ------------------------------------------------------------------------------
# 主流程
# ------------------------------------------------------------------------------
def main():
    main_col = clear_scene()
    mats = build_materials()

    build_realistic_room_and_window(main_col, mats)
    build_realistic_wall_bookshelf(main_col, mats)
    cabinet_top_z = build_cabinet_and_props(main_col, mats)
    tv_top_z = build_realistic_crt_tv(main_col, mats, cabinet_top_z)
    build_realistic_vhs_tapes(main_col, mats, cabinet_top_z)
    lamp_bulb_pos = build_realistic_lamp(main_col, mats, cabinet_top_z)
    build_realistic_cat(main_col, mats, tv_top_z)
    build_realistic_potted_plant(main_col, mats)
    build_cinematic_lighting(main_col, lamp_bulb_pos)

    export_path = resolve_export_path()
    export_to_glb(export_path)


if __name__ == "__main__":
    main()
