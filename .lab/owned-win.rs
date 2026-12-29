// The real snapshot entry points are replaced in the disposable test build.
// No enumeration of machine processes. Only query a live handle to this test binary.
#[derive(Default)]
struct LabState {
    before: Vec<ProcessEntry>,
    after: Vec<ProcessEntry>,
    paths: std::collections::HashMap<u32,String>,
    active: bool,
    activated: Option<u32>,
    reads: usize,
    lists: usize,
    deny: Option<u32>,
    native: bool,
    error: bool,
}
thread_local! { static LAB: std::cell::RefCell<LabState> = std::cell::RefCell::new(LabState::default()); }
pub(crate) const LAB_EXPECTED: &str=r"D:\LocalTest\app\ChatGPT.exe";
pub(crate) const LAB_OTHER: &str=r"C:\WindowsApps\OpenAI.Codex_0.0.1.0_test\app\ChatGPT.exe";
fn lab_add(s:&mut LabState,id:u32,parent_id:u32,path:&str,existing:bool,after:bool) {
    let name=path.rsplit('\\').next().unwrap();
    let mut executable_name=[0;260];
    for (a,b) in executable_name.iter_mut().zip(name.encode_utf16()){ *a=b; }
    let e=ProcessEntry { id, parent_id, executable_name };
    if existing {s.before.push(e);}
    if after {s.after.push(e);}
    s.paths.insert(id,path.to_owned());
}
pub(crate) fn lab_setup(pid:u32,old:bool,scenario:&str) {
    LAB.with(|c|{
      let mut s=LabState{ activated:Some(pid),error:scenario=="error",..Default::default() };
      lab_add(&mut s,pid,0,LAB_EXPECTED,old,scenario!="empty");
      if scenario=="multiple" {lab_add(&mut s,pid+1,0,LAB_OTHER,true,true);}
      if scenario=="wrong" {s.deny=Some(pid);lab_add(&mut s,pid+1,0,LAB_OTHER,true,true);}
      *c.borrow_mut()=s;
    });
}
pub(crate) fn lab_activated() -> u32 {
  LAB.with(|c|{let mut s=c.borrow_mut(); s.active=true; s.activated.unwrap()})
}
pub fn process_entries()->io::Result<Vec<ProcessEntry>> {
  LAB.with(|c|{let mut s=c.borrow_mut(); s.lists+=1;
    if s.active&&s.error{return Err(io::Error::other("synthetic snapshot error"));}
    Ok(if s.active{s.after.clone()}else{s.before.clone()})
  })
}
pub fn process_image_path(id:u32)->io::Result<PathBuf>{
  LAB.with(|c|{let mut s=c.borrow_mut(); s.reads+=1;
    if s.deny==Some(id){return Err(io::Error::from_raw_os_error(5));}
    if s.native {
        // Call the original API with our own PID, then provide a synthetic identity.
        let actual=lab_self_image(std::process::id())?;
        assert!(actual.is_absolute());
        std::hint::black_box(actual);
    }
    Ok(PathBuf::from(s.paths.get(&id).expect("unknown synthetic process")))
  })
}
pub fn process_has_exited(_id:u32)->bool{false}
pub(crate) fn lab_count()->(usize,usize){
 LAB.with(|c|{let mut s=c.borrow_mut();let t=(s.reads,s.lists);s.reads=0;s.lists=0;t})
}
pub(crate) fn lab_load(n:u32,kind:&str,native:bool)->PathBuf{
 LAB.with(|c|{
    let mut s=LabState{native,active:true,..Default::default()};
    let path=match kind{
       "renamed"=>r"D:\localtest\app\ResearchClient.exe",
       "unicode"=>r"D:\研究\项目\客户端.exe",
       _=>LAB_EXPECTED
    };
    for i in 0..n {
        let id=1000+i;
        let p=if kind=="same"{r"D:\different\ChatGPT.exe"}else{r"D:\fixed\other-program.exe"};
        lab_add(&mut s,id,0,p,false,true);
    }
    if kind!="empty" {
       lab_add(&mut s,10,0,path,false,true);
       if kind!="one" {
         lab_add(&mut s,11,10,path,false,true);
         lab_add(&mut s,12,0,LAB_OTHER,false,true);
         lab_add(&mut s,13,0,r"C:\Different\app\ChatGPT.exe",false,true);
         lab_add(&mut s,14,0,r"d:\LOCALTEST\app\chATgpT.EXE",false,true);
         lab_add(&mut s,15,0,path,false,true);
         s.deny=Some(15);
       }
    }
    *c.borrow_mut()=s;
    PathBuf::from(path)
 })
}
