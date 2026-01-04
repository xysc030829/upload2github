import {onMounted, watchEffect} from "vue"
import {useSettingStore} from "@/stores/setting.ts";

import {SoundFileOptions} from "@/config/env.ts";

export function useSound(audioSrcList?: string[], audioFileLength?: number) {
  let audioList: HTMLAudioElement[] = $ref([])
  let audioLength = $ref(1)
  let index = $ref(0)

  onMounted(() => {
    if (audioSrcList) setAudio(audioSrcList, audioFileLength)
  })

  function setAudio(audioSrcList2: string[], audioFileLength2?: number) {
    if (audioFileLength2) audioLength = audioFileLength2
    audioList = []
    for (let i = 0; i < audioLength; i++) {
      audioSrcList2.map(src => audioList.push(new Audio(src)))
    }
    index = 0
  }

  function play(volume: number = 100) {
    index++
    if (audioList.length > 1 && audioList.length !== audioLength) {
      audioList[index % audioList.length].volume = volume / 100
      audioList[index % audioList.length].play()
    } else {
      audioList[index % audioLength].volume = volume / 100
      audioList[index % audioLength].play()
    }
  }

  return {play, setAudio}
}


export function usePlayKeyboardAudio() {
  const settingStore = useSettingStore()
  const {play, setAudio} = useSound()

  watchEffect(() => {
    if (!SoundFileOptions.find(v => v.label === settingStore.keyboardSoundFile)) {
      settingStore.keyboardSoundFile = '机械键盘2'
    }
    let urlList = getAudioFileUrl(settingStore.keyboardSoundFile)
    setAudio(urlList, urlList.length === 1 ? 3 : 1)
  })

  function playAudio() {
    if (settingStore.keyboardSound) {
      play(settingStore.keyboardSoundVolume)
    }
  }

  return playAudio
}

export function usePlayBeep() {
  const settingStore = useSettingStore()
  const {play} = useSound([`/sound/beep.wav`], 1)

  function playAudio() {
    if (settingStore.effectSound) {
      play(settingStore.effectSoundVolume)
    }
  }

  return playAudio
}

export function usePlayCorrect() {
  const settingStore = useSettingStore()
  const {play} = useSound([`/sound/correct.wav`], 1)

  function playAudio() {
    if (settingStore.effectSound) {
      play(settingStore.effectSoundVolume)
    }
  }

  return playAudio
}

export function usePlayWordAudio() {
  // 直接使用离线TTS，不再依赖联网的网易云词典API
  const ttsPlay = useTTsPlayAudio()
  
  function playAudio(word: string) {
    if (!word) return
    ttsPlay(word)
  }

  return playAudio
}

// 检查浏览器是否支持 Web Speech API
function isSpeechSynthesisSupported(): boolean {
  return 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
}

// 获取可用的语音列表（处理异步加载问题）
function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) {
    return [];
  }
  return window.speechSynthesis.getVoices();
}

// 初始化语音列表（某些浏览器需要等待 voiceschanged 事件）
let voicesCache: SpeechSynthesisVoice[] = [];

if (typeof window !== 'undefined' && isSpeechSynthesisSupported()) {
  // 立即尝试获取
  voicesCache = getAvailableVoices();
  
  // 监听 voiceschanged 事件（某些浏览器需要这个）
  window.speechSynthesis.onvoiceschanged = () => {
    voicesCache = getAvailableVoices();
    console.log('语音列表已加载，共', voicesCache.length, '个语音');
  };
  
  // 如果还没有加载，尝试触发一下（某些浏览器需要）
  if (voicesCache.length === 0) {
    // 创建一个临时的 utterance 来触发 voices 加载
    const tempUtterance = new SpeechSynthesisUtterance('');
    window.speechSynthesis.speak(tempUtterance);
    window.speechSynthesis.cancel();
  }
}

export function useTTsPlayAudio() {
  let isPlay = $ref(false)
  const settingStore = useSettingStore()

  function play(text: string) {
    // 检查 API 是否支持
    if (!isSpeechSynthesisSupported()) {
      console.error('浏览器不支持 Web Speech API');
      console.error('请使用 Chrome、Edge 或 Safari 浏览器');
      alert('您的浏览器不支持语音合成功能，请使用 Chrome、Edge 或 Safari 浏览器');
      return;
    }
    
    if (!text) {
      console.warn('播放文本为空');
      return;
    }
    
    console.log('准备播放:', text);
    
    const synth = window.speechSynthesis;
    
    // 如果正在播放，先停止
    if (isPlay || synth.speaking || synth.pending) {
      isPlay = false;
      synth.cancel();
      // 等待取消完成
      setTimeout(() => {
        doPlayWithVoices(text);
      }, 50);
      return;
    }
    
    doPlayWithVoices(text);
  }
  
  function doPlayWithVoices(text: string) {
    // 获取当前可用的语音列表
    let voices = getAvailableVoices();
    if (voices.length === 0) {
      voices = voicesCache;
    }
    
    console.log('当前可用语音数量:', voices.length);
    if (voices.length > 0) {
      console.log('可用语音列表:', voices.map(v => `${v.name} (${v.lang})`));
    }
    
    if (voices.length === 0) {
      console.warn('未找到可用的语音，尝试等待加载...');
      // 如果还没有加载，等待一下再试
      setTimeout(() => {
        voices = getAvailableVoices();
        console.log('延迟后获取到的语音数量:', voices.length);
        if (voices.length > 0) {
          doPlay(text, voices);
        } else {
          console.error('无法加载语音列表');
          console.error('请检查：1. 浏览器是否支持 Web Speech API 2. 系统是否安装了语音包');
          alert('无法加载语音列表。\n\n请检查：\n1. 使用 Chrome、Edge 或 Safari 浏览器\n2. 系统是否安装了英语语音包\n3. 刷新页面重试');
        }
      }, 500);
      return;
    }
    
    doPlay(text, voices);
  }
  
  function doPlay(text: string, voices: SpeechSynthesisVoice[]) {
    let msg = new SpeechSynthesisUtterance();
    msg.text = text
    msg.rate = settingStore.wordSoundSpeed;
    msg.volume = settingStore.wordSoundVolume / 100
    msg.pitch = 1;
    
    // 根据设置选择美音或英音
    const lang = settingStore.soundType === 'uk' ? 'en-GB' : 'en-US';
    msg.lang = lang;
    
    // 检测浏览器类型
    const isChrome = /Chrome/.test(navigator.userAgent) && /Google Inc/.test(navigator.vendor);
    const isEdge = /Edg/.test(navigator.userAgent);
    
    // Chrome 浏览器中，Google 语音可能无法正常工作（需要网络连接），优先使用 Microsoft 语音
    // Edge 浏览器中，Microsoft 语音工作正常
    let selectedVoice: SpeechSynthesisVoice | undefined;
    
    if (isChrome || isEdge) {
      // 优先使用 Microsoft 语音（离线可用）
      selectedVoice = voices.find(v => {
        if (v.name.startsWith('Microsoft')) {
          if (settingStore.soundType === 'uk') {
            return v.lang === 'en-GB';
          } else {
            return v.lang === 'en-US';
          }
        }
        return false;
      });
      
      // 如果没找到 Microsoft 语音，再找其他匹配的
      if (!selectedVoice) {
        selectedVoice = voices.find(v => {
          if (settingStore.soundType === 'uk') {
            return v.lang === 'en-GB' || (v.lang.startsWith('en') && v.name.toLowerCase().includes('british'));
          } else {
            return v.lang === 'en-US' || (v.lang.startsWith('en') && (v.name.includes("Female") || v.name.toLowerCase().includes('american')));
          }
        });
      }
    } else {
      // 其他浏览器，正常选择
      selectedVoice = voices.find(v => {
        if (settingStore.soundType === 'uk') {
          return v.lang === 'en-GB' || (v.lang.startsWith('en') && v.name.toLowerCase().includes('british'));
        } else {
          return v.lang === 'en-US' || (v.lang.startsWith('en') && (v.name.includes("Female") || v.name.toLowerCase().includes('american')));
        }
      });
    }
    
    // 如果没找到匹配的，则选择任何英语语音（但排除 Google 语音，如果可能）
    if (!selectedVoice) {
      if (isChrome) {
        // Chrome 中尽量避免 Google 语音
        selectedVoice = voices.find(v => v.lang.startsWith('en') && !v.name.startsWith('Google'));
      }
      if (!selectedVoice) {
        selectedVoice = voices.find(v => v.lang.startsWith('en'));
      }
    }
    
    // 如果还是没找到，使用默认语音
    if (selectedVoice) {
      msg.voice = selectedVoice;
      console.log('使用语音:', selectedVoice.name, selectedVoice.lang);
    } else {
      console.warn('未找到匹配的英语语音，使用默认语音');
    }
    
    // 保存 selectedVoice 用于后续检测
    const usedVoice = selectedVoice;
    
    // 添加错误处理
    msg.onerror = (event) => {
      // "interrupted" 错误是正常的，当新语音播放时会中断旧的，这是预期行为
      if (event.error === 'interrupted') {
        console.log('语音播放被中断（正常情况，新播放替换了旧的）');
      } else {
        console.error('语音播放错误:', event.error, event);
      }
      isPlay = false;
    };
    
    msg.onend = () => {
      isPlay = false;
    };
    
    msg.onstart = () => {
      isPlay = true;
      console.log('✓ 开始播放:', text);
    };
    
    msg.onpause = () => {
      console.log('语音已暂停');
    };
    
    msg.onresume = () => {
      console.log('语音已恢复');
    };
    
    // 检查 speechSynthesis 状态和音量设置
    const synth = window.speechSynthesis;
    console.log('speechSynthesis 状态:', {
      speaking: synth.speaking,
      pending: synth.pending,
      paused: synth.paused
    });
    console.log('音量设置:', {
      wordSoundVolume: settingStore.wordSoundVolume,
      calculatedVolume: settingStore.wordSoundVolume / 100
    });
    
    // 检查音量是否为 0
    if (settingStore.wordSoundVolume === 0) {
      console.warn('音量设置为 0，不会播放声音');
      return;
    }
    
    // 如果正在播放或暂停，先取消所有
    if (synth.speaking || synth.pending) {
      console.log('取消之前的语音播放');
      synth.cancel();
    }
    
    // 确保在用户交互后播放（某些浏览器需要）
    // 先尝试直接播放
    try {
      synth.speak(msg);
      console.log('已调用 speechSynthesis.speak()');
      
      // 添加超时检测，如果 1 秒后还没有开始播放，可能是被阻止了
      const checkTimeout = setTimeout(() => {
        if (!synth.speaking && !synth.pending) {
          console.warn('警告：语音可能没有开始播放');
          const isChrome = /Chrome/.test(navigator.userAgent) && /Google Inc/.test(navigator.vendor);
          
          if (isChrome && usedVoice?.name.startsWith('Google')) {
            console.warn('检测到 Chrome 浏览器使用 Google 语音可能无法正常工作');
            console.warn('Google 语音可能需要网络连接，即使浏览器支持离线 TTS');
            console.warn('建议：');
            console.warn('1. 检查网络连接（Google 语音可能需要联网）');
            console.warn('2. 尝试使用 Edge 浏览器（Microsoft 语音完全离线）');
            console.warn('3. 或者安装 Microsoft 英语语音包');
          } else {
            console.warn('可能的原因：');
            console.warn('1. 浏览器安全限制（需要用户交互）');
            console.warn('2. 系统音量或浏览器标签页被静音');
            console.warn('3. 语音引擎未正确初始化');
            console.warn('建议：尝试点击页面后再播放，或检查系统音量设置');
          }
        }
        clearTimeout(checkTimeout);
      }, 1000);
    } catch (error) {
      console.error('调用 speechSynthesis.speak() 失败:', error);
      isPlay = false;
    }
  }

  return play
}

export function usePlayAudio(url: string) {
  new Audio(url).play().then(r => void 0)
}

export function getAudioFileUrl(name: string) {
  if (name === '机械键盘') {
    return [
      `/sound/key-sounds/jixie/机械0.mp3`,
      `/sound/key-sounds/jixie/机械1.mp3`,
      `/sound/key-sounds/jixie/机械2.mp3`,
      `/sound/key-sounds/jixie/机械3.mp3`,
    ]
  } else {
    return [`/sound/key-sounds/${name}.mp3`]
  }
}