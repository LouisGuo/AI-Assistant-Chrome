#!/usr/bin/env python3
# -*- coding: utf-8 -*-

import os
import base64
import re
from pathlib import Path


def get_image_mime_type(file_path):
    """根据文件扩展名获取MIME类型"""
    ext = os.path.splitext(file_path)[1].lower()
    mime_types = {
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.gif': 'image/gif',
        '.svg': 'image/svg+xml',
        '.webp': 'image/webp',
        '.ico': 'image/x-icon'
    }
    return mime_types.get(ext, 'image/png')


def image_to_base64(file_path):
    """将图片文件转换为base64编码"""
    try:
        with open(file_path, 'rb') as f:
            image_data = f.read()
        mime_type = get_image_mime_type(file_path)
        base64_data = base64.b64encode(image_data).decode('utf-8')
        return f"data:{mime_type};base64,{base64_data}"
    except Exception as e:
        print(f"警告: 无法读取图片 {file_path}: {e}")
        return None


def merge_html_resources(html_file, output_file):
    """合并HTML中的CSS和图片资源"""
    html_dir = os.path.dirname(os.path.abspath(html_file))
    
    with open(html_file, 'r', encoding='utf-8') as f:
        html_content = f.read()
    
    # 处理CSS文件 - 将<link>标签替换为<style>标签
    css_pattern = r'<link[^>]*href=["\']([^"\']+\.css)["\'][^>]*>'
    
    def replace_css(match):
        css_link = match.group(0)
        css_path = match.group(1)
        
        # 处理相对路径
        if css_path.startswith('../'):
            css_full_path = os.path.normpath(os.path.join(html_dir, css_path))
        else:
            css_full_path = os.path.join(html_dir, css_path)
        
        # 读取CSS内容
        try:
            with open(css_full_path, 'r', encoding='utf-8') as f:
                css_content = f.read()
            print(f"已合并CSS: {css_path}")
            return f'<style>\n{css_content}\n</style>'
        except Exception as e:
            print(f"警告: 无法读取CSS文件 {css_full_path}: {e}")
            return match.group(0)
    
    html_content = re.sub(css_pattern, replace_css, html_content)
    
    # 处理JS文件 - 将<script src>替换为内联<script>
    js_pattern = r'<script[^>]*src=["\']([^"\']+\.js)["\'][^>]*></script>'
    
    def replace_js(match):
        js_path = match.group(1)
        
        if js_path.startswith('../'):
            js_full_path = os.path.normpath(os.path.join(html_dir, js_path))
        else:
            js_full_path = os.path.join(html_dir, js_path)
        
        try:
            with open(js_full_path, 'r', encoding='utf-8') as f:
                js_content = f.read()
            print(f"已合并JS: {js_path}")
            return f'<script>\n{js_content}\n</script>'
        except Exception as e:
            print(f"警告: 无法读取JS文件 {js_full_path}: {e}")
            return match.group(0)
    
    html_content = re.sub(js_pattern, replace_js, html_content)
    
    # 处理图片 - 将src属性转换为base64
    img_pattern = r'<img[^>]*src=["\']([^"\']+)["\'][^>]*>'
    
    def replace_img(match):
        img_tag = match.group(0)
        img_src = match.group(1)
        
        # 跳过已经是data URI的图片
        if img_src.startswith('data:'):
            return img_tag
        
        # 处理相对路径
        if img_src.startswith('../'):
            img_full_path = os.path.normpath(os.path.join(html_dir, img_src))
        else:
            img_full_path = os.path.join(html_dir, img_src)
        
        # 转换为base64
        base64_data = image_to_base64(img_full_path)
        if base64_data:
            print(f"已转换图片: {img_src}")
            return re.sub(r'src=["\'][^"\']+["\']', f'src="{base64_data}"', img_tag)
        else:
            return img_tag
    
    html_content = re.sub(img_pattern, replace_img, html_content)
    
    # 写入输出文件
    with open(output_file, 'w', encoding='utf-8') as f:
        f.write(html_content)
    
    print(f"\n完成! 输出文件: {output_file}")
    print(f"文件大小: {os.path.getsize(output_file) / 1024:.2f} KB")


if __name__ == '__main__':
    html_file = 'site/index.html'
    output_file = 'site/index_dist.html'
    
    if not os.path.exists(html_file):
        print(f"错误: 找不到文件 {html_file}")
        exit(1)
    
    merge_html_resources(html_file, output_file)