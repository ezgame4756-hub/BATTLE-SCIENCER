"""Render the rigged model's animation frames for the existing 2D arena."""
import bpy, os, math
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
scene=bpy.context.scene
rig=bpy.data.objects['Einstein rig']
for track in rig.animation_data.nla_tracks: track.mute=True
scene.render.engine='CYCLES';scene.cycles.samples=8
scene.render.resolution_x=256;scene.render.resolution_y=256;scene.render.resolution_percentage=100
scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG'
out=os.path.join(ROOT,'assets','einstein-motion');os.makedirs(out,exist_ok=True)
for direction in range(8):
    # Camera is at (4,-7); rotate the model to match each screen-space direction.
    rig.rotation_euler.z=math.pi-math.atan2(7,4)-direction*math.pi/4
    for name,frames in {'Idle':[1,16,32,48], 'Run':[1,5,9,13,17,21], 'Photon':[1,5,10,18], 'Punch':[1,9,13,20,28]}.items():
        rig.animation_data.action=bpy.data.actions[name]
        for i,frame in enumerate(frames):
            scene.frame_set(frame);scene.render.filepath=os.path.join(out,f'{name.lower()}-{direction}-{i}.png')
            bpy.ops.render.render(write_still=True)
print('SPRITES COMPLETE')
