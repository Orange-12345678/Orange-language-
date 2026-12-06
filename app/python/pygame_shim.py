
import sys, types, asyncio, os, json, math
def write(*values, sep=" ", end="\n"):
 print(*values, sep=sep, end=end)
from js import orangeDraw, orangeEvents, orangeSetCanvas, orangeImageInfo, orangeBlit, orangeMakeText
class Rect:
 def __init__(self,x,y,w,h): self.x=int(x); self.y=int(y); self.width=int(w); self.height=int(h)
 @property
 def left(self): return self.x
 @property
 def top(self): return self.y
 @property
 def right(self): return self.x+self.width
 @property
 def bottom(self): return self.y+self.height
 @property
 def center(self): return (self.x+self.width//2,self.y+self.height//2)
 @center.setter
 def center(self,value): self.x=int(value[0])-self.width//2; self.y=int(value[1])-self.height//2
 @property
 def centerx(self): return self.x+self.width//2
 @centerx.setter
 def centerx(self,value): self.x=int(value)-self.width//2
 @property
 def centery(self): return self.y+self.height//2
 @centery.setter
 def centery(self,value): self.y=int(value)-self.height//2
 @property
 def w(self): return self.width
 @property
 def h(self): return self.height
 @property
 def topleft(self): return (self.x,self.y)
 def collidepoint(self,p): return self.x<=p[0]<self.right and self.y<=p[1]<self.bottom
 def colliderect(self,r): return self.x<r.x+r.width and self.x+self.width>r.x and self.y<r.y+r.height and self.y+self.height>r.y
 def move(self,dx,dy): return Rect(self.x+dx,self.y+dy,self.width,self.height)
 def copy(self): return Rect(self.x,self.y,self.width,self.height)
 def __iter__(self): return iter((self.x,self.y,self.width,self.height))
class Surface:
 def __init__(self,w,h,image_path=None,text_id=None): self.width=int(w); self.height=int(h); self.image_path=image_path; self.text_id=text_id
 def fill(self,color): orangeDraw("clear",0,0,0,0,str(color))
 def blit(self,source,dest):
  x,y=dest[:2]
  if source.image_path: orangeBlit(source.image_path,int(x),int(y),source.width,source.height)
  elif source.text_id: orangeBlit(source.text_id,int(x),int(y),source.width,source.height)
  return Rect(x,y,source.width,source.height)
 def get_width(self): return self.width
 def get_height(self): return self.height
 def get_size(self): return (self.width,self.height)
 def get_rect(self,**kwargs):
  r=Rect(0,0,self.width,self.height)
  if "topleft" in kwargs: r.x,r.y=kwargs["topleft"]
  if "center" in kwargs: r.x=kwargs["center"][0]-self.width//2; r.y=kwargs["center"][1]-self.height//2
  return r
 def convert(self): return self
 def convert_alpha(self): return self
class Clock:
 async def tick(self,fps=60): await asyncio.sleep(1/max(1,int(fps))); return int(1000/max(1,int(fps)))
class Event:
 def __init__(self,typ,key=None,pos=None,button=None): self.type=typ; self.key=key; self.pos=pos; self.button=button
class Display:
 def set_mode(self,size):
  global current_surface
  current_surface=Surface(*size); orangeSetCanvas(int(size[0]),int(size[1])); return current_surface
 def set_caption(self,title): pass
 def flip(self): pass
 update=flip
 def get_surface(self): return current_surface
class Draw:
 def rect(self,surface,color,rect,width=0,*args,**kwargs):
  x,y,w,h=rect; orangeDraw("rect",x,y,w,h,str(color),int(width))
 def circle(self,surface,color,center,radius,width=0):
  x,y=center; orangeDraw("circle",x,y,radius,0,str(color),int(width))
 def line(self,surface,color,start,end,width=1):
  orangeDraw("line",start[0],start[1],end[0],end[1],str(color),int(width))
 def polygon(self,surface,color,points,width=0):
  orangeDraw("polygon",0,0,0,0,str(color),int(width),json.dumps(points))
class Events:
 def get(self): return [Event(t,k,p,b) for t,k,p,b in orangeEvents()]
class KeyState:
 def __getitem__(self,k): return bool(orangeEvents("key_"+str(k)))
class Keys:
 def get_pressed(self): return KeyState()
class Mouse:
 def get_pos(self): return tuple(orangeEvents("mouse_pos"))
 def get_pressed(self,num_buttons=3): return (bool(orangeEvents("mouse_1")),bool(orangeEvents("mouse_2")),bool(orangeEvents("mouse_3")))
class Time: Clock=Clock
class Image:
 def load(self,path):
  p=str(path); w,h=orangeImageInfo(p); return Surface(w,h,p)
class Transform:
 def scale(self,surface,size): return Surface(int(size[0]),int(size[1]),surface.image_path,surface.text_id)
 smoothscale=scale
class FontObj:
 def __init__(self,size,color="white"): self.size=int(size); self.color=str(color)
 def render(self,text,antialias,color=None,background=None):
  col=str(color or self.color); tid,w,h=orangeMakeText(str(text),self.size,col)
  return Surface(w,h,None,tid)
class Font:
 def SysFont(self,name,size,bold=False,italic=False): return FontObj(size)
 def Font(self,name,size): return FontObj(size)
class Vector2:
 def __init__(self,x=0,y=None):
  if y is None and not isinstance(x,(int,float)): self.x,self.y=float(x[0]),float(x[1])
  elif y is None: self.x,self.y=float(x),0.0
  else: self.x,self.y=float(x),float(y)
 def __iter__(self): return iter((self.x,self.y))
 def __len__(self): return 2
 def __getitem__(self,i): return (self.x,self.y)[i]
 def __setitem__(self,i,v):
  if i==0: self.x=float(v)
  elif i==1: self.y=float(v)
  else: raise IndexError(i)
 def __repr__(self): return f"<Vector2({self.x}, {self.y})>"
 def __eq__(self,o):
  try: o=Vector2(o); return self.x==o.x and self.y==o.y
  except: return False
 def __add__(self,o): o=Vector2(o); return Vector2(self.x+o.x,self.y+o.y)
 def __sub__(self,o): o=Vector2(o); return Vector2(self.x-o.x,self.y-o.y)
 def __mul__(self,o):
  if isinstance(o,(int,float)): return Vector2(self.x*o,self.y*o)
  o=Vector2(o); return self.x*o.x+self.y*o.y
 def __rmul__(self,o): return self*o
 def __truediv__(self,o): return Vector2(self.x/o,self.y/o)
 def __neg__(self): return Vector2(-self.x,-self.y)
 def __iadd__(self,o): v=self+o; self.x,self.y=v.x,v.y; return self
 def __isub__(self,o): v=self-o; self.x,self.y=v.x,v.y; return self
 def __imul__(self,o): v=self*o; self.x,self.y=(v.x,v.y) if isinstance(v,Vector2) else (v,v); return self
 def __itruediv__(self,o): self.x/=o; self.y/=o; return self
 def copy(self): return Vector2(self.x,self.y)
 def update(self,*a): v=Vector2(*a) if len(a)==2 else Vector2(a[0]); self.x,self.y=v.x,v.y
 def length(self): return math.hypot(self.x,self.y)
 def length_squared(self): return self.x*self.x+self.y*self.y
 def magnitude(self): return self.length()
 def normalize(self):
  n=self.length()
  if n==0: raise ValueError("Cannot normalize a vector with zero length")
  return self/n
 def normalize_ip(self):
  n=self.length()
  if n==0: raise ValueError("Cannot normalize a vector with zero length")
  self.x/=n; self.y/=n
 def scale_to_length(self,n):
  v=self.normalize()*n; self.x,self.y=v.x,v.y
 def dot(self,o): o=Vector2(o); return self.x*o.x+self.y*o.y
 def distance_to(self,o): return (self-Vector2(o)).length()
 def angle_to(self,o):
  o=Vector2(o); den=self.length()*o.length()
  if den==0: raise ValueError("Cannot calculate angle with a zero-length vector")
  cross=self.x*o.y-self.y*o.x
  return math.degrees(math.acos(max(-1,min(1,self.dot(o)/den))))*(1 if cross>=0 else -1)
 def rotate(self,a):
  a=math.radians(a); c=math.cos(a); sn=math.sin(a)
  return Vector2(self.x*c-self.y*sn,self.x*sn+self.y*c)
 def rotate_ip(self,a):
  v=self.rotate(a); self.x,self.y=v.x,v.y
 def lerp(self,o,t):
  o=Vector2(o); return Vector2(self.x+(o.x-self.x)*t,self.y+(o.y-self.y)*t)
 def move_towards(self,o,d):
  o=Vector2(o); delta=o-self; n=delta.length()
  return o if n<=d or n==0 else self+delta*(d/n)
 def as_polar(self): return (self.length(),math.degrees(math.atan2(-self.y,self.x)))
 @classmethod
 def from_polar(cls,p):
  r,a=p; a=math.radians(a); return cls(r*math.cos(a),-r*math.sin(a))
class Vector3:
 def __init__(self,x=0,y=None,z=None):
  if y is None and z is None and not isinstance(x,(int,float)): self.x,self.y,self.z=map(float,x[:3])
  elif y is None and z is None: self.x,self.y,self.z=float(x),0.0,0.0
  else: self.x,self.y,self.z=float(x),float(y or 0),float(z or 0)
 def __iter__(self): return iter((self.x,self.y,self.z))
 def __len__(self): return 3
 def __getitem__(self,i): return (self.x,self.y,self.z)[i]
 def __repr__(self): return f"<Vector3({self.x}, {self.y}, {self.z})>"
 def __add__(self,o): o=Vector3(o); return Vector3(self.x+o.x,self.y+o.y,self.z+o.z)
 def __sub__(self,o): o=Vector3(o); return Vector3(self.x-o.x,self.y-o.y,self.z-o.z)
 def __mul__(self,o):
  if isinstance(o,(int,float)): return Vector3(self.x*o,self.y*o,self.z*o)
  o=Vector3(o); return self.x*o.x+self.y*o.y+self.z*o.z
 def __rmul__(self,o): return self*o
 def __truediv__(self,o): return Vector3(self.x/o,self.y/o,self.z/o)
 def length(self): return math.sqrt(self.x*self.x+self.y*self.y+self.z*self.z)
 def length_squared(self): return self.x*self.x+self.y*self.y+self.z*self.z
 def normalize(self):
  n=self.length()
  if n==0: raise ValueError("Cannot normalize a vector with zero length")
  return self/n
 def dot(self,o): o=Vector3(o); return self.x*o.x+self.y*o.y+self.z*o.z
 def cross(self,o):
  o=Vector3(o); return Vector3(self.y*o.z-self.z*o.y,self.z*o.x-self.x*o.z,self.x*o.y-self.y*o.x)
 def distance_to(self,o): return (self-Vector3(o)).length()
 def copy(self): return Vector3(self.x,self.y,self.z)
class PygameMath(types.ModuleType):
 Vector2=Vector2
 Vector3=Vector3
 def clamp(self,v,lo,hi): return max(lo,min(hi,v))
 def lerp(self,a,b,t): return a+(b-a)*t
 def normalize(self,v): return Vector2(v).normalize()
pygame_math=PygameMath("pygame.math")


pygame=types.ModuleType("pygame"); pygame.init=lambda:(1,0); pygame.quit=lambda:None
pygame.display=Display(); pygame.draw=Draw(); pygame.event=Events(); pygame.key=Keys(); pygame.mouse=Mouse(); pygame.time=Time()
pygame.image=Image(); pygame.transform=Transform(); pygame.font=Font(); pygame.math=pygame_math
pygame.QUIT=256; pygame.KEYDOWN=768; pygame.KEYUP=769; pygame.MOUSEBUTTONDOWN=1025; pygame.MOUSEBUTTONUP=1026; pygame.MOUSEMOTION=1024
pygame.K_LEFT="left"; pygame.K_RIGHT="right"; pygame.K_UP="up"; pygame.K_DOWN="down"
pygame.K_SPACE="space"; pygame.K_ESCAPE="escape"; pygame.K_a="a"; pygame.K_d="d"; pygame.K_w="w"; pygame.K_s="s"
pygame.K_RETURN="enter"; pygame.K_LSHIFT="shift"; pygame.K_LCTRL="control"
pygame.Rect=Rect; pygame.Surface=Surface
current_surface=None
sys.modules["pygame"]=pygame; sys.modules["pygame.math"]=pygame_math
