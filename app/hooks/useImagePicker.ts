import { useCallback, useState } from 'react'
import * as ImagePicker from 'expo-image-picker'
import { hapticLight } from '../components/Utils'

export interface AttachedImage {
  uri: string
  base64: string
}

export interface UseImagePickerParams {
  onImagePicked: (image: AttachedImage) => void
  onError: (message: string) => void
}

export interface UseImagePickerReturn {
  isPickingImage: boolean
  pickImage: () => Promise<void>
}

export function useImagePicker({
  onImagePicked,
  onError
}: UseImagePickerParams): UseImagePickerReturn {
  const [isPickingImage, setIsPickingImage] = useState(false)

  const pickImage = useCallback(async (): Promise<void> => {
    if (isPickingImage) return
    setIsPickingImage(true)
    try {
      const permissionResult =
        await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (!permissionResult.granted) {
        onError('Permission to access photos is required')
        return
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: 'images',
        quality: 0.8,
        base64: true
      })
      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0]
        if (asset.base64) {
          onImagePicked({ uri: asset.uri, base64: asset.base64 })
          hapticLight()
        }
      }
    } catch (error) {
      onError('Failed to pick image')
      console.error('Image picker error:', error)
    } finally {
      setIsPickingImage(false)
    }
  }, [isPickingImage, onImagePicked, onError])

  return { isPickingImage, pickImage }
}
