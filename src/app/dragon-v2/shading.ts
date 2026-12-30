import * as T from "three";

// The GLB contains hand-painted linear vertex colors. Work in linear space and
// keep the cornea, lashes and sparkles close to the original pigments.
export function satin(base: T.Material, colored: boolean) {
  const m = new T.MeshLambertMaterial({
    vertexColors: colored,
    side: T.DoubleSide,
    shadowSide: T.DoubleSide,
    color: base instanceof T.MeshStandardMaterial ? base.color : 0xffffff,
  });
  m.name = base.name;
  const key = m.name.replace(/\.\d+$/, "");
  const flat = ["iris", "ink", "light"].includes(key);
  const skin = key === "skin";
  const metal = ["gold", "gem"].includes(key);
  const specular = flat
    ? 0
    : skin
      ? 0.026
      : metal
        ? 0.53
        : key === "silk"
          ? 0.149
          : key === "hair"
            ? 0.085
            : 0.105;
  const shadow = flat ? 0 : skin ? 0.42 : key === "hair" ? 0.87 : 0.93;
  const shine = flat ? 0 : skin ? 0.05 : metal ? 0.47 : 0.3;
  m.customProgramCacheKey = () => "starlit-v2";
  m.onBeforeCompile = (shader) => {
    shader.uniforms.finish = { value: new T.Vector4(specular, shadow, shine, metal ? 1 : 0) };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <shadowmap_pars_fragment>",
        `
        #include <shadowmap_pars_fragment>
        #include <shadowmask_pars_fragment>
        uniform vec4 finish;
      `,
      )
      .replace(
        /#include <lights_lambert_fragment>[\s\S]*?#include <envmap_fragment>/,
        `
        // Soft light tied to the orbiting camera gives all four views the
        // same white point. The shadow camera follows the key light.
        vec3 key = normalize(vec3(-0.44, 0.57, 0.8));
        float nl = dot(normal, key);
        float nv = clamp(normal.z, 0.0, 1.0);
        float shadow = getShadowMask();
        float light = 0.58*smoothstep(-.74,.88,nl) + 0.42*smoothstep(-.12,.25,nl);
        float exposure = clamp(light * shadow, 0., 1.);
        vec3 diffuseTint = mix(vec3(.55,.487,.674), vec3(1.023,1.015,1.005), exposure);
        vec3 albedo = diffuseColor.rgb;
        vec3 color = albedo * mix(vec3(1.0), diffuseTint, finish.y);
        color *= mix(vec3(1.),vec3(.88,.84,.86),finish.w);
        vec3 halfDir = normalize(key+vec3(0.,0.,1.));
        float specular = pow(max(dot(normal,halfDir),0.),mix(48.,102.,finish.w));
        float sheen = smoothstep(.52,.88,dot(normal,normalize(vec3(.87,.24,.12))));
        color += vec3(1.,.925,.86)*specular*finish.x*shadow;
        color += vec3(.86,.91,1.)*sheen*pow(1.-nv,1.5)*finish.z;
        // A thin, plum-colored terminator instead of an inflated duplicate mesh.
        color *= mix(vec3(1.),vec3(.76,.64,.77),(1.-smoothstep(.01,.23,nv))*finish.y);
        vec3 outgoingLight = color;
      `,
      );
  };
  return m;
}

// A small depth difference test adds a hairline at overlaps without duplicating
// skinned geometry. MSAA resolves the colors before the contour pass.
export function contour(renderer: T.WebGLRenderer, software: boolean) {
  const depth = new T.DepthTexture(1, 1, T.UnsignedIntType);
  const target = new T.WebGLRenderTarget(1, 1, {
    depthTexture: depth,
    samples: software ? 0 : Math.min(4, renderer.capabilities.maxSamples),
  });
  const uniforms = {
    colors: { value: target.texture },
    depths: { value: depth },
    stepSize: { value: new T.Vector2(1, 1) },
    scale: { value: 1 },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec2 vUv;
      void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D colors, depths;
      uniform vec2 stepSize;
      uniform float scale;
      float pocket(vec2 dir,float center) {
        float gap = center - texture2D(depths,vUv + dir*stepSize).r;
        return smoothstep(.0002*scale,.0020*scale,gap) * (1.-smoothstep(.004,.013,gap));
      }
      void main(){
        vec4 color = texture2D(colors,vUv);
        if(color.a<.002) discard;
        float z = texture2D(depths, vUv).r;
        vec2 sx = vec2(stepSize.x, 0.);
        vec2 sy = vec2(0., stepSize.y);
        float up = texture2D(depths, vUv+sy).r;
        float down = texture2D(depths, vUv-sy).r;
        float left = texture2D(depths, vUv-sx).r;
        float right = texture2D(depths, vUv+sx).r;
        float d = max(abs(up+down-2.*z),abs(left+right-2.*z));
        float edge = smoothstep(.00055*scale,.0025*scale,d);
        vec3 base = color.rgb/max(color.a,.001);
        float r = 2.4/scale;
        float shade = pocket(vec2(r,0.),z) + pocket(vec2(-r,0.),z)
          + pocket(vec2(0.,r),z) + pocket(vec2(0.,-r),z)
          + pocket(vec2(r,r)*1.6,z) + pocket(vec2(r,-r)*1.6,z)
          + pocket(vec2(-r,r)*1.6,z) + pocket(vec2(-r,-r)*1.6,z);
        base *= mix(vec3(1.),vec3(.56,.435,.57),edge);
        base *= 1.-vec3(.059,.077,.054)*shade;
        gl_FragColor = vec4(base,color.a);
        #include <colorspace_fragment>
        gl_FragColor.rgb *= color.a;
      }
    `,
    depthTest: false,
    depthWrite: false,
    blending: T.NoBlending,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const camera = new T.Camera();
  return {
    resize(width: number, height: number, active: boolean) {
      const samples = software ? 0 : Math.min(active ? 2 : 4, renderer.capabilities.maxSamples);
      if (samples !== target.samples) {
        target.dispose();
        target.samples = samples;
      }
      target.setSize(width, height);
      uniforms.stepSize.value.set(1 / width, 1 / height);
    },
    render(scene: T.Scene, modelCamera: T.OrthographicCamera) {
      uniforms.scale.value = 1 / Math.sqrt(modelCamera.zoom);
      renderer.setRenderTarget(target);
      renderer.render(scene, modelCamera);
      renderer.setRenderTarget(null);
      renderer.render(quad, camera);
    },
    dispose() {
      target.dispose();
      quad.geometry.dispose();
      material.dispose();
    },
  };
}
