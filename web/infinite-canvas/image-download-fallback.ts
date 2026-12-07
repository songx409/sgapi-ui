import { toast } from "sonner";
import { workbenchMessageOptions } from "@workbench/components/ui/sonner";
import { isExternalImageUrl } from "@workbench/services/image-storage";

// A remote image can be displayed but cannot always be saved as a Blob.
export function offerExternalImage(url: string | undefined, error: unknown) {
    if (!(error instanceof TypeError) || !isExternalImageUrl(url)) return false;
    toast.warning("下载失败，请稍后重试", {
        ...workbenchMessageOptions.warning,
        id: "external-image-download",
        action: { label: "查看原图", onClick: () => window.open(url, "_blank", "noopener,noreferrer") },
    });
    return true;
}
